import { LIP_LINE, MOUTH_ANCHOR } from "./mouth-rig.js";
import { PIVOTS } from "./rig-config.js";

export const LIP_COLOR = "#46352a";

const ARCH = 13;
const WIDTH = 0.72;
const DEPTH = 42;
const NARROWEST = 0.5;
const RIPPLE = 4.5;
const FULL_OPEN_BOTTOM = 427;

const mix = (from, to, t) => from + (to - from) * t;

export function frownLips(
  cols,
  { drop, width },
  {
    mouthFrown: frown,
    mouthNarrow: narrow = 0,
    mouthSoft: soft = 0,
    mouthTremble: tremble = 0,
  },
  time = 0,
) {
  const { x: ax, y: ay } = MOUTH_ANCHOR;
  const left = cols[0][0];
  const right = cols[cols.length - 1][0];
  const half = (right - left) / 2;
  const centre = (left + right) / 2;
  const squeeze = WIDTH * (1 - narrow * NARROWEST);
  const opened = Math.min(1, drop * 3);
  const sway = tremble * (1 - 0.85 * opened);
  const lift = soft * (1 - 0.45 * opened);
  return cols.map(([x, upper, lower]) => {
    const u = (x - centre) / half;
    const ripple = sway * RIPPLE * Math.sin(u * 8 + Math.sin(time * 7) * 0.7);
    const archY =
      ay + ARCH * (1 - sway * 0.6) * (1 - 1.5 * lift) * u * u + ripple;
    const sag = DEPTH * drop * Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.6));
    return {
      x: mix(ax + (x - ax) * width, ax + u * half * squeeze * width, frown),
      upper: mix(upper, archY, frown),
      lower: mix(ay + (lower - ay) * drop, archY + sag, frown),
    };
  });
}

export function drawFrownMouth(ctx, inside, lips, hx, headParallax, open) {
  const trace = (points) => {
    for (const [x, y] of points) ctx.lineTo(x, y);
  };
  const upper = lips.map(({ x, upper }) => [x, upper]);
  const lower = lips.map(({ x, lower }) => [x, lower]).reverse();

  ctx.save();
  ctx.translate(
    PIVOTS.mouth.x + headParallax.mouthX,
    PIVOTS.mouth.y + headParallax.mouthY,
  );
  ctx.scale(1 - Math.abs(hx) * 0.08, 1);
  ctx.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);
  ctx.strokeStyle = LIP_COLOR;
  ctx.lineWidth = LIP_LINE;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (open) {
    const { y: ay } = MOUTH_ANCHOR;
    const bottom = Math.max(...lower.map(([, y]) => y));
    ctx.save();
    ctx.beginPath();
    trace([...upper, ...lower]);
    ctx.closePath();
    ctx.clip();
    ctx.translate(0, ay);
    ctx.scale(1, (bottom - ay) / (FULL_OPEN_BOTTOM - ay));
    ctx.translate(0, -ay);
    ctx.drawImage(inside, 0, 0);
    ctx.restore();
    ctx.beginPath();
    trace(lower);
    ctx.stroke();
  }
  ctx.beginPath();
  trace(upper);
  ctx.stroke();
  ctx.restore();
}
