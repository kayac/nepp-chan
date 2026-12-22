import { type Camera, cameraToPlace, type Size } from "~/lib/live2d/camera";
import type { Motion } from "~/lib/live2d/createRig";

// 丸の直径を 1 としたキャンバスの一辺。上と左右に、はみ出しと跳ねる動きのぶんの余白を取る
const CANVAS_SIDE = 1.5;

// 正方形のキャンバスに対する丸の位置と半径（キャンバスの一辺 = 1）。丸の下端はキャンバスの下端に付く
const CIRCLE = {
  x: 0.5,
  y: 1 - 0.5 / CANVAS_SIDE,
  r: 0.5 / CANVAS_SIDE,
};

// 丸の中心からこの高さ（半径 = 1）までは丸の外へはみ出せる。肩より下に置くので、振った手が途中で切れない
const OVERFLOW_UNTIL = 0.6;

// 丸の中心に置く絵の点と、丸の半径に当たる絵の長さ（1024 四方の絵の座標）
const FRAMING = { x: 424, y: 394, radius: 262 };

// 丸の上端から顎まで（丸の直径 = 1）。全部の表情を撮って、おじぎでいちばん下がったコマに合わせた
const CHIN = 0.68;
// しゅんとする動きだけは、顔がまるごと沈む
const SUNKEN_CHINS: Record<string, number> = { shrink: 0.8 };

export const LOWEST_CHIN = Math.max(CHIN, ...Object.values(SUNKEN_CHINS));

/** ここより下なら、顔と口に重ならない */
export const chinOf = (motion: Motion | null) =>
  SUNKEN_CHINS[motion?.id ?? ""] ?? CHIN;

export const cameraFor = (size: Size): Camera => {
  const side = Math.min(size.width, size.height);
  if (side <= 0) return { zoom: 1, panX: 0, panY: 0 };
  return cameraToPlace({
    size,
    model: FRAMING,
    screen: { x: CIRCLE.x * side, y: CIRCLE.y * side },
    scale: (CIRCLE.r * side) / FRAMING.radius,
  });
};

const percent = (value: number) => `${(value * 100).toFixed(3)}%`;
const ARC_STEPS = 48;

export const popOutClipPath = () => {
  const from = Math.asin(OVERFLOW_UNTIL);
  const arc = Array.from({ length: ARC_STEPS + 1 }, (_, i) => {
    const angle = from + ((Math.PI - 2 * from) * i) / ARC_STEPS;
    return [
      CIRCLE.x + CIRCLE.r * Math.cos(angle),
      CIRCLE.y + CIRCLE.r * Math.sin(angle),
    ];
  });
  const edge = CIRCLE.y + CIRCLE.r * OVERFLOW_UNTIL;
  const points = [[0, 0], [1, 0], [1, edge], ...arc, [0, edge]];
  return `polygon(${points.map(([x, y]) => `${percent(x)} ${percent(y)}`).join(", ")})`;
};

/** 丸の要素を親にしたキャンバスの置き方 */
export const CANVAS_BOX = {
  width: percent(CANVAS_SIDE),
  height: percent(CANVAS_SIDE),
  left: percent((1 - CANVAS_SIDE) / 2),
  bottom: "0%",
};

/** キャンバスの箱を親にした、丸の位置 */
export const CIRCLE_IN_CANVAS = {
  left: percent(CIRCLE.x - CIRCLE.r),
  top: percent(CIRCLE.y - CIRCLE.r),
  width: percent(CIRCLE.r * 2),
  height: percent(CIRCLE.r * 2),
};

export const FRONT_RIM_CLIP_PATH = `inset(${percent((1 + OVERFLOW_UNTIL) / 2)} 0 0 0)`;
