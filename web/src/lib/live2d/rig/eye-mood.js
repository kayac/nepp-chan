// Eyelids that come down over a round iris, and eyes wet with tears. The rig's own half-closed eye squashes the whole
// eye, iris included. All coordinates are relative to the eye pivot.
const OPENINGS = {
  left: { x: 0, y: -5, rx: 28, ry: 31, outer: -1 },
  right: { x: 1, y: -4, rx: 32, ry: 30, outer: 1 },
};
const DROP = 46;
const FLATTEN = 0.55;
// The closed-eye stroke sags. Its height at the eye's centre line, and how far up it sits when the eyes are cast down.
const CLOSED_LINE = { left: 12, right: 13 };
const SAG = 11;
const RAISED = 12;
const LOWERING = 24;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// 0 = the open eye's arched lash, 1 = the sagging stroke of lowered lids. The two swap within a few frames, at the
// height where they meet: a slow crossfade shows two lashes.
const sagging = ({ castDown = 0 }) => clamp01((castDown - 0.46) / 0.08);
const raised = ({ castDown = 0 }) => RAISED + (1 - castDown) * LOWERING;
const archedLid = ({ lid = 0, castDown = 0 }) => Math.max(lid, castDown * 0.9);

/**
 * Moves the upper lash to the lid line. lid: 0 = open, 1 = down to the lower edge. lidTilt (radians): plus lowers the
 * outer corner, minus the inner one. A tilted lid also comes down, or its raised end would lift off the eye.
 */
export function placeLid(ctx, side, extra) {
  const { lidTilt = 0 } = extra;
  const lid = archedLid(extra);
  const { y, ry, rx, outer } = OPENINGS[side];
  const flat = 1 - Math.max(0, lid) * FLATTEN;
  const top = y - ry;
  ctx.translate(
    0,
    top + lid * DROP + Math.abs(Math.sin(lidTilt)) * rx * 0.8 - top * flat,
  );
  ctx.rotate(lidTilt * outer);
  ctx.scale(1, flat);
}

/** Cuts the eye away above the lid line. ctx holds the painted eye alone. */
export function cutAboveLid(ctx, side, extra) {
  const { lidTilt = 0 } = extra;
  if (archedLid(extra) < 0.01 && Math.abs(lidTilt) < 0.01) return;
  const { x, y, rx, ry, outer } = OPENINGS[side];
  if (sagging(extra) >= 0.5) {
    ctx.save();
    ctx.translate(0, CLOSED_LINE[side] - SAG - raised(extra));
    ctx.rotate(lidTilt * outer);
    ctx.globalCompositeOperation = "destination-out";
    ctx.beginPath();
    ctx.moveTo(-90, -160);
    ctx.lineTo(-rx - 12, 0);
    ctx.quadraticCurveTo(x, SAG * 2, rx + 12, 0);
    ctx.lineTo(90, -160);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    return;
  }
  ctx.save();
  placeLid(ctx, side, extra);
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.moveTo(-90, y);
  ctx.lineTo(-90, -160);
  ctx.lineTo(90, -160);
  ctx.lineTo(90, y);
  ctx.lineTo(x + rx, y);
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/** Fades the arched lash out as the lowered-lid stroke takes over. */
export const lashAlpha = (extra) => 1 - sagging(extra);

/** The closed-eye stroke, raised so that the lower half of the iris shows under it. It slides shut with a blink. */
export function drawLoweredLid(ctx, side, closedImg, pivot, extra, open) {
  const alpha = sagging(extra) * clamp01(open / 0.28);
  if (alpha < 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(0, -raised(extra) * clamp01(open));
  ctx.rotate((extra.lidTilt ?? 0) * OPENINGS[side].outer);
  ctx.drawImage(closedImg, -pivot.x, -pivot.y);
  ctx.restore();
}

/** Water along the lower lid and trembling highlights, kept inside the painted eye. */
export function wetEye(ctx, side, amount = 0, time = 0) {
  if (amount < 0.02) return;
  const { x, rx } = OPENINGS[side];
  const level = 25 - 9 * amount;
  const wave = (u) => Math.sin(u * 5 + time * 3.4) * 1.4;
  ctx.save();
  ctx.globalCompositeOperation = "source-atop";
  ctx.globalAlpha = Math.min(1, amount);
  ctx.beginPath();
  ctx.moveTo(x - rx - 2, 40);
  for (let u = -1; u <= 1.001; u += 0.125)
    ctx.lineTo(x + u * (rx + 2), level - 11 * u * u + wave(u));
  ctx.lineTo(x + rx + 2, 40);
  ctx.closePath();
  ctx.fillStyle = "rgba(205, 238, 247, 0.55)";
  ctx.fill();
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 2;
  ctx.stroke();
  const shake = Math.sin(time * 9) * 0.8;
  ctx.fillStyle = "#ffffff";
  for (const [dx, dy, r] of [
    [-9, 2, 5],
    [11, 4, 3.2],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx + shake, dy - shake * 0.5, r * amount, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
