import { type Camera, cameraToPlace, type Size } from "~/lib/live2d/camera";
import type { Motion } from "~/lib/live2d/createRig";

export type ScreenShape = "landscape" | "small" | "medium" | "large" | "wide";

export const shapeOf = ({ width, height }: Size) => {
  if (height <= 500 && width > height) return "landscape";
  if (width >= 1152) return "wide";
  if (height < 640) return "small";
  return height <= 840 ? "medium" : "large";
};

export const isCompact = (shape: ScreenShape) =>
  shape === "landscape" || shape === "small" || shape === "medium";

const CANVAS_SIDE = 1.5;

const CIRCLE = {
  x: 0.5,
  y: 1 - 0.5 / CANVAS_SIDE,
  r: 0.5 / CANVAS_SIDE,
};

const OVERFLOW_UNTIL = 0.6;

const FRAMING = { x: 424, y: 394, radius: 262 };
const NEWYEAR_FRAMING = { x: 414, y: 343, radius: 315 };

const CHIN = 0.68;
const SUNKEN_CHINS: Record<string, number> = { shrink: 0.8 };

const LOWEST_CHIN = Math.max(CHIN, ...Object.values(SUNKEN_CHINS));

export const FACE_ROW = 0.7;

export const chinOf = (motion: Motion | null, shape: ScreenShape) =>
  shape === "medium" ? LOWEST_CHIN : (SUNKEN_CHINS[motion?.id ?? ""] ?? CHIN);

export const newyearChinOf = (motion: Motion | null, shape: ScreenShape) => {
  const { y, radius } = FRAMING;
  const chin = y + (chinOf(motion, shape) * 2 - 1) * radius;
  return ((chin - NEWYEAR_FRAMING.y) / NEWYEAR_FRAMING.radius + 1) / 2;
};

const cameraOn =
  (framing: typeof FRAMING) =>
  (size: Size): Camera => {
    const side = Math.min(size.width, size.height);
    if (side <= 0) return { zoom: 1, panX: 0, panY: 0 };
    return cameraToPlace({
      size,
      model: framing,
      screen: { x: CIRCLE.x * side, y: CIRCLE.y * side },
      scale: (CIRCLE.r * side) / framing.radius,
    });
  };

export const cameraFor = cameraOn(FRAMING);

export const newyearCameraFor = cameraOn(NEWYEAR_FRAMING);

const percent = (value: number) => `${(value * 100).toFixed(3)}%`;
const ARC_STEPS = 48;

export const popOutClipPath = (overflowUntil = OVERFLOW_UNTIL, rim = 1) => {
  const from = Math.asin(overflowUntil);
  const arc = Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const angle = from + ((Math.PI - 2 * from) * i) / ARC_STEPS;
    return [
      CIRCLE.x + CIRCLE.r * rim * Math.cos(angle),
      CIRCLE.y + CIRCLE.r * rim * Math.sin(angle),
    ];
  });
  const edge = CIRCLE.y + CIRCLE.r * rim * overflowUntil;
  const points = [[0, 0], [1, 0], [1, edge], ...arc, [0, edge]];
  return `polygon(${points.map(([x, y]) => `${percent(x)} ${percent(y)}`).join(", ")})`;
};

export const CANVAS_BOX = {
  width: percent(CANVAS_SIDE),
  height: percent(CANVAS_SIDE),
  left: percent((1 - CANVAS_SIDE) / 2),
  bottom: "0%",
};

export const CIRCLE_IN_CANVAS = {
  left: percent(CIRCLE.x - CIRCLE.r),
  top: percent(CIRCLE.y - CIRCLE.r),
  width: percent(CIRCLE.r * 2),
  height: percent(CIRCLE.r * 2),
};

export const frontRimClipPath = (overflowUntil = OVERFLOW_UNTIL) =>
  `inset(${percent((1 + overflowUntil) / 2)} 0 0 0)`;

export const FRONT_RIM_CLIP_PATH = frontRimClipPath();
