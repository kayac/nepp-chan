import type { Camera, Size } from "./camera";
import type { PartImages } from "./character";
import {
  approachPoint,
  FOLLOW_RATE,
  type Gaze,
  movesEyes,
  NO_OFFSETS,
  OwnGaze,
} from "./gaze";
import { BlendedPhysics } from "./motionBlend";
import { lipProfiles } from "./rig/mouth-rig";
import { splitNeckArt } from "./rig/neck-seam";
import { RigRenderer } from "./rig/renderer";
import { createDefaultParams, EXPRESSIONS, PARTS } from "./rig/rig-config";
import { drawTrimmedInPlace, toFullFrame } from "./trimmedParts";
import { VoiceLipSync, type VoiceSource } from "./voiceMouth";

export const TALK_MOTION = "talk";

export interface Motion {
  id: string;
  repeat?: boolean;
}

export type Rig = ReturnType<typeof createRig>;

interface Options {
  canvas: HTMLCanvasElement;
  images: PartImages;
  cameraFor: (size: Size) => Camera;
}

const STILL_STEP = 1 / 60;
const STILL_FRAMES = 96;

const clampUnit = (x: number) => Math.min(1, Math.max(-1, x));

export const createRig = ({ canvas, images, cameraFor }: Options) => {
  // splitNeckArt と lipProfiles は、全面の座標で画素を読む
  const full = {
    face_base: toFullFrame(images.face_base),
    scarf_collar: toFullFrame(images.scarf_collar),
    neck: toFullFrame(images.neck),
    mouth3_upper: toFullFrame(images.mouth3_upper),
    mouth3_lower: toFullFrame(images.mouth3_lower),
  };
  const parts = { ...images, ...splitNeckArt(full) };
  const renderer = new RigRenderer(canvas);
  renderer.lipCols = lipProfiles(full.mouth3_upper, full.mouth3_lower);
  // iOS Safari は、canvas の画素を GC されるまで抱えたままにする
  for (const frame of Object.values(full)) {
    frame.width = 0;
    frame.height = 0;
  }
  for (const ctx of [
    renderer.ctx,
    renderer.eyeCtxL,
    renderer.eyeCtxR,
    renderer.headCtx,
  ]) {
    drawTrimmedInPlace(ctx);
  }
  const lipSync = new VoiceLipSync();
  const visible = Object.fromEntries(PARTS.map((p) => [p.id, p.visible]));
  const state = {
    params: createDefaultParams(),
    extra: { ...EXPRESSIONS[0].extra },
    activeMotion: null as string | null,
    autoBlink: true,
    mouseTrack: true,
    mouse: { x: 0, y: 0, targetX: 0, targetY: 0 },
    lipSync: undefined as ReturnType<typeof lipSync.stepTalk> | undefined,
  };

  let physics = new BlendedPhysics();
  let pose: ReturnType<typeof physics.step> | null = null;
  let reducedMotion = false;
  let talking = false;
  let repeat = false;
  const ownGaze = new OwnGaze();
  let gaze: Gaze | undefined;
  let motionMovesEyes = false;
  let frame = 0;
  let previous = 0;

  const advance = (dt: number) => {
    state.lipSync = lipSync.stepTalk(dt, talking);
    pose = physics.step(dt, state);
    // 話しているあいだの口は口パクが持つ。rig は poutMouth だけ止めず、声の切れ目でちらつく
    if (talking) pose.extra = { ...pose.extra, poutMouth: 0 };
  };

  const draw = () => {
    if (!pose) return;
    const size = renderer.pendingSize ?? {
      width: renderer.viewW,
      height: renderer.viewH,
    };
    renderer.render(parts, visible, pose, cameraFor(size));
  };

  const tick = (now: number) => {
    const dt = Math.min(0.05, Math.max(0.001, (now - previous) / 1000));
    previous = now;
    if (gaze) {
      const { pointed, offsets } = ownGaze.step(dt, gaze, motionMovesEyes);
      Object.assign(state.mouse, pointed);
      Object.assign(state.params, offsets);
    } else {
      const { targetX: x, targetY: y } = state.mouse;
      Object.assign(
        state.mouse,
        approachPoint(state.mouse, { x, y }, FOLLOW_RATE, dt),
      );
    }
    advance(dt);
    draw();
    if (physics.motionFinished) {
      if (repeat) physics.startMotion();
      else setMotion(null);
    }
    frame = requestAnimationFrame(tick);
  };

  const drawStill = () => {
    physics = new BlendedPhysics();
    lipSync.restartTalk();
    state.mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
    Object.assign(state.params, NO_OFFSETS);
    for (let i = 0; i < STILL_FRAMES; i++) advance(STILL_STEP);
    draw();
  };

  const setMotion = (motion: Motion | null) => {
    state.activeMotion = motion?.id ?? null;
    motionMovesEyes = movesEyes(state.activeMotion);
    repeat = motion?.repeat ?? false;
    if (reducedMotion) drawStill();
    else physics.startMotion();
  };

  const setTalking = (value: boolean) => {
    talking = value;
    lipSync.restartTalk();
    if (reducedMotion) drawStill();
  };

  const setReducedMotion = (reduced: boolean) => {
    cancelAnimationFrame(frame);
    reducedMotion = reduced;
    state.autoBlink = !reduced;
    if (reduced) {
      drawStill();
      return;
    }
    previous = performance.now();
    frame = requestAnimationFrame(tick);
  };

  const pointFrom = (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / Math.max(1, rect.width);
    const y = (event.clientY - rect.top) / Math.max(1, rect.height);
    return {
      x: clampUnit((x - 0.5) * 2),
      y: clampUnit(-(y - 0.42) * 2),
    };
  };
  const press = (event: PointerEvent) => {
    if (event.isPrimary) ownGaze.press(pointFrom(event));
  };
  const release = (event: PointerEvent) => {
    if (event.isPrimary) ownGaze.release();
  };
  const lookAt = (event: PointerEvent) => {
    const at = pointFrom(event);
    if (event.isPrimary) {
      // 窓の外などで離すと、離した知らせが届かない
      if (event.buttons === 0) ownGaze.release();
      else ownGaze.drag(at);
    }
    if (reducedMotion || event.pointerType !== "mouse") return;
    state.mouse.targetX = at.x;
    state.mouse.targetY = at.y;
  };
  const lookAhead = () => {
    state.mouse.targetX = 0;
    state.mouse.targetY = 0;
  };
  window.addEventListener("pointerdown", press);
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
  window.addEventListener("pointermove", lookAt);
  document.documentElement.addEventListener("pointerleave", lookAhead);

  // 静止画のときは毎フレームの描画が無く、renderer が受け取った新しい大きさが反映されない
  const stillResize = new ResizeObserver(() => {
    if (reducedMotion) draw();
  });
  stillResize.observe(canvas);

  const destroy = () => {
    cancelAnimationFrame(frame);
    stillResize.disconnect();
    renderer.resizeObserver.disconnect();
    window.removeEventListener("pointerdown", press);
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    window.removeEventListener("pointermove", lookAt);
    document.documentElement.removeEventListener("pointerleave", lookAhead);
  };

  return {
    setMotion,
    setTalking,
    setVoice: (voice: VoiceSource | null) => lipSync.setVoice(voice),
    setReducedMotion,
    setGaze: (next?: Gaze) => {
      gaze = next;
    },
    destroy,
  };
};
