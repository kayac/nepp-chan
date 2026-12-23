import type { Point } from "./camera";
import { MODEL_SIZE } from "./rig/rig-config";

type DrawImage = (image: CanvasImageSource, ...args: number[]) => void;

const offsets = new WeakMap<CanvasImageSource, Point>();
const hooked = new WeakSet<CanvasRenderingContext2D>();

export const placeTrimmed = (image: HTMLImageElement, at: Point) => {
  offsets.set(image, at);
  return image;
};

export const drawTrimmedInPlace = (ctx: CanvasRenderingContext2D) => {
  if (hooked.has(ctx)) return;
  hooked.add(ctx);
  const draw = ctx.drawImage.bind(ctx) as DrawImage;
  const drawInPlace: DrawImage = (image, ...args) => {
    const at = offsets.get(image);
    if (!at) return draw(image, ...args);
    if (args.length === 2) return draw(image, args[0] + at.x, args[1] + at.y);
    const [sx, sy, sw, sh, dx, dy, dw, dh] =
      args.length === 8 ? args : [0, 0, MODEL_SIZE, MODEL_SIZE, ...args];
    const { naturalWidth, naturalHeight } = image as HTMLImageElement;
    const x0 = Math.max(sx, at.x);
    const y0 = Math.max(sy, at.y);
    const x1 = Math.min(sx + sw, at.x + naturalWidth);
    const y1 = Math.min(sy + sh, at.y + naturalHeight);
    if (x1 <= x0 || y1 <= y0) return;
    const kx = dw / sw;
    const ky = dh / sh;
    draw(
      image,
      x0 - at.x,
      y0 - at.y,
      x1 - x0,
      y1 - y0,
      dx + (x0 - sx) * kx,
      dy + (y0 - sy) * ky,
      (x1 - x0) * kx,
      (y1 - y0) * ky,
    );
  };
  ctx.drawImage = drawInPlace as CanvasRenderingContext2D["drawImage"];
};

// lipProfiles は naturalWidth で絵の大きさを読む
export const toFullFrame = (image: HTMLImageElement) => {
  const at = offsets.get(image) ?? { x: 0, y: 0 };
  const canvas = document.createElement("canvas");
  canvas.width = MODEL_SIZE;
  canvas.height = MODEL_SIZE;
  (canvas.getContext("2d") as CanvasRenderingContext2D).drawImage(
    image,
    at.x,
    at.y,
  );
  return Object.assign(canvas, {
    naturalWidth: MODEL_SIZE,
    naturalHeight: MODEL_SIZE,
  });
};
