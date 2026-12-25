import type { CameraFor } from "./camera";
import type { Parts } from "./character";
import {
  addOffsets,
  approachPoint,
  FOLLOW_RATE,
  type Gaze,
  movesEyes,
  OwnGaze,
} from "./gaze";
import { BlendedPhysics } from "./motionBlend";
import { RigRenderer } from "./pixi/rigRenderer";
import { clamp } from "./rig/math";
import { createDefaultParams, EXPRESSIONS } from "./rig/rig-config";
import { VoiceLipSync, type VoiceSource } from "./voiceMouth";

export interface Motion {
  id: string;
  repeat?: boolean;
}

export type Expression = (typeof EXPRESSIONS)[number];

export type Rig = Awaited<ReturnType<typeof createRig>>;

interface Options {
  container: HTMLElement;
  parts: Parts;
  cameraFor: CameraFor;
}

const paramsOf = ({ params }: Expression) => ({
  ...createDefaultParams(),
  ...params,
});

const STILL_STEP = 1 / 60;
const STILL_FRAMES = 96;
const MIN_FRAME_MS = 10;
const RAISE_VIEW_RATE = 9;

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
  let face = paramsOf(EXPRESSIONS[0]);
  const state = {
    params: face,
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
  let raised = 0;

  const advance = (dt: number) => {
    state.lipSync = lipSync.stepTalk(dt, talking);
    pose = physics.step(dt, state);
    if (talking) pose.extra = { ...pose.extra, poutMouth: 0 };
    const target = pose.armSwitchL.alphaB || pose.armSwitchR.alphaB ? 1 : 0;
    raised += (target - raised) * (1 - Math.exp(-dt * RAISE_VIEW_RATE));
  };

  const draw = () => {
    if (pose) renderer.render(pose, cameraFor(renderer.size, raised));
  };

  const tick = (now: number) => {
    if (now - previous < MIN_FRAME_MS) {
      frame = requestAnimationFrame(tick);
      return;
    }
    const dt = clamp((now - previous) / 1000, 0.001, 0.05);
    previous = now;
    if (gaze) {
      const { pointed, offsets } = ownGaze.step(dt, gaze, motionMovesEyes);
      Object.assign(state.mouse, pointed);
      state.params = addOffsets(face, offsets);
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
    state.params = face;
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

  const setExpression = (expression: Expression = EXPRESSIONS[0]) => {
    face = paramsOf(expression);
    state.params = face;
    state.extra = { ...expression.extra };
    if (reducedMotion) drawStill();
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
      x: clamp((x - 0.5) * 2, -1, 1),
      y: clamp(-(y - 0.42) * 2, -1, 1),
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
    setExpression,
    setTalking,
    setVoice: (voice: VoiceSource | null) => lipSync.setVoice(voice),
    setReducedMotion,
    setGaze: (next?: Gaze) => {
      gaze = next;
    },
    destroy,
  };
};
