// Marks the original art has no parts for, drawn with the same outline as the mouth: sweat, tears and a sigh.
import { LIP_COLOR } from "./frown-mouth.js";
import { LIP_LINE } from "./mouth-rig.js";
import { PIVOTS } from "./rig-config.js";

const WATER = "#bfe6f2";

function drop(ctx, x, y, scale, angle, alpha) {
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(0, -23);
  ctx.bezierCurveTo(5, -10, 13, -2, 13, 8);
  ctx.bezierCurveTo(13, 24, -13, 24, -13, 8);
  ctx.bezierCurveTo(-13, -2, -5, -10, 0, -23);
  ctx.closePath();
  ctx.fillStyle = WATER;
  ctx.fill();
  ctx.strokeStyle = LIP_COLOR;
  ctx.lineWidth = LIP_LINE / scale;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 7, 7, Math.PI * 0.6, Math.PI * 1.05);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.stroke();
  ctx.restore();
}

// progress 0..1: the breath leaves the mouth, swells and fades.
function drawSigh(ctx, progress, alpha, headParallax) {
  const scale = 0.6 + progress * 0.9;
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.sin(progress * Math.PI) * 1.6) * alpha;
  ctx.translate(
    PIVOTS.mouth.x + headParallax.mouthX - 36 - progress * 96,
    PIVOTS.mouth.y + headParallax.mouthY + 26 + progress * 30,
  );
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(30, -12);
  ctx.bezierCurveTo(16, -30, -8, -26, -12, -14);
  ctx.bezierCurveTo(-34, -20, -44, 6, -24, 13);
  ctx.bezierCurveTo(-16, 28, 8, 26, 12, 14);
  ctx.bezierCurveTo(20, 14, 27, 8, 30, -2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = LIP_COLOR;
  ctx.lineWidth = LIP_LINE / scale;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

export function drawMoodMarks(ctx, pose, hx, headParallax) {
  const {
    sweat = 0,
    tears = 0,
    tearFall = 0,
    sigh = 0,
    sighRise = 0,
  } = pose.extra;
  const { eyeX, eyeY, cheekX, cheekY } = headParallax;
  if (sweat > 0.02)
    drop(
      ctx,
      532 + eyeX,
      266 + eyeY + Math.sin(pose.time * 2.2) * 2,
      1.35,
      -0.22,
      sweat,
    );
  if (tears > 0.02) {
    const left = PIVOTS.eyeLeft.x - 22 + eyeX - hx * 1.5;
    const right = PIVOTS.eyeRight.x + 26 + eyeX + hx * 1.5;
    const y = PIVOTS.eyeLeft.y + 28 + eyeY;
    const size = 0.5 + Math.sin(pose.time * 3) * 0.03;
    drop(ctx, left, y, size, 0.3, tears);
    drop(ctx, right, y + 1, size, -0.3, tears);
    if (tearFall > 0)
      drop(
        ctx,
        left - 4 + (cheekX - eyeX) * tearFall,
        y + 6 + (cheekY - eyeY) * tearFall + tearFall * 44,
        0.55,
        0.12,
        tears * Math.min(1, (1 - tearFall) * 4),
      );
  }
  if (sigh > 0.02 && sighRise > 0.02)
    drawSigh(ctx, sighRise, sigh, headParallax);
}
