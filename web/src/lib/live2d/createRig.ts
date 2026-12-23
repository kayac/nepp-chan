import type { Camera, Size } from "./camera";
import type { Parts } from "./character";
import {
  approachPoint,
  FOLLOW_RATE,
  type Gaze,
  movesEyes,
  NO_OFFSETS,
  OwnGaze,
} from "./gaze";
import { BlendedPhysics } from "./motionBlend";
import { RigRenderer } from "./pixi/rigRenderer";
import { createDefaultParams, EXPRESSIONS } from "./rig/rig-config";
import { VoiceLipSync, type VoiceSource } from "./voiceMouth";

export interface Motion {
  id: string;
  repeat?: boolean;
}

export type Rig = Awaited<ReturnType<typeof createRig>>;

interface Options {
  container: HTMLElement;
  parts: Parts;
  cameraFor: (size: Size) => Camera;
}

const STILL_STEP = 1 / 60;
const STILL_FRAMES = 96;
// 120Hz の画面では 1 コマおきに描く。毎コマ描いても、電池と熱が増えるだけ
const MIN_FRAME_MS = 10;

const clampUnit = (x: number) => Math.min(1, Math.max(-1, x));

// WebGL の renderer は、破棄するとき canvas の context を失わせる。作り直しで同じ canvas を使い回さない
export const createRig = async ({ container, parts, cameraFor }: Options) => {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, {
    display: "block",
    width: "100%",
    height: "100%",
  });
  container.append(canvas);
  const renderer = await RigRenderer.create(canvas, parts).catch((error) => {
    canvas.remove();
    throw error;
  });
  const lipSync = new VoiceLipSync();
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
    if (pose) renderer.render(pose, cameraFor(renderer.size));
  };

  const tick = (now: number) => {
    if (now - previous < MIN_FRAME_MS) {
      frame = requestAnimationFrame(tick);
      return;
    }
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

  // 静止画のときは毎フレームの描画が無い。新しい大きさも、失って戻った WebGL の context も、描き直すまで映らない
  const redrawIfStill = () => {
    if (reducedMotion) draw();
  };
  const stillResize = new ResizeObserver(redrawIfStill);
  stillResize.observe(canvas);
  canvas.addEventListener("webglcontextrestored", redrawIfStill);

  const destroy = () => {
    cancelAnimationFrame(frame);
    stillResize.disconnect();
    renderer.destroy();
    canvas.remove();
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
