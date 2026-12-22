import {
  cutAboveLid,
  drawLoweredLid,
  lashAlpha,
  placeLid,
  wetEye,
} from "./eye-mood.js";
import { drawFrownMouth, frownLips } from "./frown-mouth.js";
import { headFormAt } from "./head-form.js";
import { drawMoodMarks } from "./mood-marks.js";
import {
  LIP_LINE,
  lipProfiles,
  MOUTH_ANCHOR,
  mouthShape,
} from "./mouth-rig.js";
import {
  chinDrop,
  drawJawLine,
  drawNeckStrip,
  drawScarfShade,
  scarfFollow,
} from "./neck-seam.js";
import { ARM_B_SHOW_AT, armBAngles } from "./physics.js";
import { ARM_B_JOINTS, MODEL_SIZE, PIVOTS } from "./rig-config.js";

const MID_ARM_FROM = 0.58;
const MID_ARM_TO = 0.68;
const currentDpr = () => Math.min(window.devicePixelRatio || 1, 2);

// The face turns as a curved surface (Live2D's face warp deformer): points near the face centre move furthest, the
// contour hardly at all, so the eyes and mouth travel further than the outline and the near side compresses.
// Parts translated rigidly instead read as a flat card sliding sideways.
const HEAD_WARP = {
  cx: 406,
  cy: 290,
  rx: 215,
  ry: 195,
  ampX: 40,
  ampY: 22,
  cols: 12,
  rows: 11,
  parallaxKeep: 0.5,
};
// Model-space box the warped head parts are painted into: the parts plus room for hair sway and parallax.
const HEAD_BUF = { x: 90, y: -60, w: 720, h: 600 };
const RIGHT_HAIR_FOLLOW = 8;
// Chin bottom on the face part, and the neck row hidden under the scarf that stays with the body.
// followX < 1: the neck's ragged fur sides would slide out past the scarf if it took the chin's whole sideways move.
const NECK_CHIN = { x: 406, y: 436, bottom: 476, followX: 0.3 };
// The painted face already looks a little to the left, so the right turn reads as fully turned by Head X +20; past it
// the turn keeps going at a fraction of the rate instead of squeezing the face further.
const X_KNEE = 20 / 30;
const X_FRONT = { rate: 0.25, eye: 0.25 };
const easeRightTurn = (hx, rate) =>
  hx > X_KNEE ? X_KNEE + (hx - X_KNEE) * rate : hx;

// Depth parallax of the head parts: the nearer the part to the viewer, the further it slides when the head turns.
function headParallaxFor(hx, hy, keep, rightFollow) {
  return {
    faceX: hx * 5 * keep,
    faceY: -hy * 4 * keep,
    cheekX: hx * 13 * keep,
    cheekY: -hy * 9 * keep,
    eyeX: hx * 15 * keep,
    eyeY: -hy * 10.5 * keep,
    browX: hx * 16 * keep,
    browY: -hy * 12 * keep,
    noseX: hx * 19 * keep,
    noseY: -hy * 13 * keep,
    mouthX: hx * 17.5 * keep,
    mouthY: -hy * 11.5 * keep,
    hairFrontX: hx * 14 * keep,
    hairFrontY: -hy * 8.5 * keep,
    hairSideLeftX: hx * 12.5 * keep,
    // On the right turn the right side hair rides with the face beneath it, so the right eye does not run into it.
    hairSideRightX: hx * 13.5 * keep + rightFollow * Math.max(0, hx),
    hairSideY: -hy * 7.5 * keep,
    // The beret is drawn unwarped on top, so it keeps its full slide to stay seated on the warped crown.
    beretX: hx * 11.5,
    beretY: -hy * 8.5,
  };
}

/**
 * Custom HTML5 Canvas Live2D-style Rig Renderer
 * - Hierarchical bone transforms (Feet -> Body -> Scarf/Arms -> Neck/Head -> Features/Hair/Beret)
 * - 2.5D head parallax across depth planes + anatomical seam backing
 * - True offscreen sclera-clipped iris gaze + dynamic eyelid squash/crossfade
 * - Continuous C1 affine-sheared strip mesh bending (zero cracks, zero sawtooth!)
 */
export class RigRenderer {
  constructor(canvas, { search = "" } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");

    // Offscreen buffers for sclera-clipped eyes (200x200 local around each eye)
    this.eyeBufSize = 200;
    this.eyeCanvasL = document.createElement("canvas");
    this.eyeCanvasL.width = this.eyeBufSize;
    this.eyeCanvasL.height = this.eyeBufSize;
    this.eyeCtxL = this.eyeCanvasL.getContext("2d");

    this.eyeCanvasR = document.createElement("canvas");
    this.eyeCanvasR.width = this.eyeBufSize;
    this.eyeCanvasR.height = this.eyeBufSize;
    this.eyeCtxR = this.eyeCanvasR.getContext("2d");

    const qs = new URLSearchParams(search);
    this.headWarp = qs.get("warp") !== "0";
    this.headKeyform = qs.get("keyform") !== "0";
    this.mouthRig = qs.get("mouth") !== "0";
    this.backHair = qs.get("backhair") !== "0";
    this.bangFix = qs.get("bangfix") !== "0";
    this.xTurn = qs.get("xturn") !== "0";
    this.neckFix = qs.get("neckfix") !== "0";
    this.xFront =
      qs.get("xfront") === "0"
        ? null
        : {
            rate: parseFloat(qs.get("xfrontRate") ?? X_FRONT.rate),
            eye: parseFloat(qs.get("xfrontEye") ?? X_FRONT.eye),
          };
    this.lipCols = null;
    this.headCanvas = document.createElement("canvas");
    this.headCtx = this.headCanvas.getContext("2d");

    const rect = canvas.getBoundingClientRect();
    this.pendingSize = { width: rect.width, height: rect.height };
    // Setting canvas.width clears the bitmap, so the new size is applied in render() rather than in this callback
    this.resizeObserver = new ResizeObserver((entries) => {
      const { width, height } = entries[entries.length - 1].contentRect;
      this.pendingSize = { width, height };
    });
    this.resizeObserver.observe(canvas);
  }

  turnX(headX, part = "rate") {
    const hx = headX / 30;
    return this.xFront ? easeRightTurn(hx, this.xFront[part]) : hx;
  }

  resize() {
    const dpr = currentDpr();
    const { width, height } = this.pendingSize ?? {
      width: this.viewW,
      height: this.viewH,
    };
    this.pendingSize = null;
    const w = Math.max(1, Math.round(width * dpr));
    const h = Math.max(1, Math.round(height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
    this.dpr = dpr;
    this.viewW = width;
    this.viewH = height;
  }

  /**
   * Continuous affine-sheared horizontal strip bending from yStart to yEnd.
   * Each strip is sheared along X so adjacent edges meet exactly (zero sawtooth!).
   */
  // tipBend: the lagging second pendulum link, felt mostly near the tips (t^3) so the strand curves into an S.
  drawVerticalBent(
    ctx,
    img,
    yStart,
    yEnd,
    bendX,
    waveAmp,
    wavePhase,
    slices = 40,
    tipBend = 0,
  ) {
    if (!img) return;
    // Soft-clamp extreme displacements so hair/scarf stays organic at 2x physics + max wind
    const clampedBend = Math.tanh(bendX / 48) * 44;
    const clampedTip = Math.tanh(tipBend / 34) * 30;
    const clampedWave = Math.min(10, waveAmp);
    const span = Math.max(1, yEnd - yStart);
    const sliceH = span / slices;

    const offsetAt = (t) =>
      clampedBend * t * t +
      clampedTip * t * t * t +
      Math.sin(wavePhase - t * 2.6) * clampedWave * t * t;

    for (let i = 0; i < slices; i++) {
      const t0 = i / slices;
      const t1 = (i + 1) / slices;
      const y0 = yStart + t0 * span;
      const y1 = yStart + t1 * span;
      const h = y1 - y0;
      const dx0 = offsetAt(t0);
      const dx1 = offsetAt(t1);
      const shear = (dx1 - dx0) / h;

      // Extend strip source slightly (+0.8px) to prevent subpixel seam lines
      const pad = i === slices - 1 ? 0 : 0.85;
      ctx.save();
      ctx.transform(1, 0, shear, 1, dx0 - shear * y0, 0);
      ctx.drawImage(
        img,
        0,
        y0,
        MODEL_SIZE,
        h + pad,
        0,
        y0,
        MODEL_SIZE,
        h + pad,
      );
      ctx.restore();
    }
  }

  /**
   * Continuous affine-stretched & sheared vertical strip bending for the fluffy tail
   * from hip root (xStart) to teal tip (xEnd). Zero vertical cracks or stripes!
   */
  drawBentTail(
    ctx,
    img,
    xStart,
    xEnd,
    bendY,
    bendX,
    waveAmp,
    wavePhase,
    slices = 44,
  ) {
    if (!img) return;
    const clampedBendY = Math.tanh(bendY / 42) * 36;
    const clampedBendX = Math.tanh(bendX / 42) * 32;
    const clampedWave = Math.min(11, waveAmp);
    const span = Math.max(1, xEnd - xStart);

    const offsetAt = (t) => {
      const c = t * t;
      return {
        dx:
          clampedBendX * c +
          Math.sin(wavePhase - t * 2.4) * clampedWave * 0.4 * c,
        dy: clampedBendY * c + Math.cos(wavePhase - t * 2.7) * clampedWave * c,
      };
    };

    for (let i = 0; i < slices; i++) {
      const t0 = i / slices;
      const t1 = (i + 1) / slices;
      const x0 = xStart + t0 * span;
      const x1 = xStart + t1 * span;
      const w = x1 - x0;

      const o0 = offsetAt(t0);
      const o1 = offsetAt(t1);
      const destX0 = x0 + o0.dx;
      const destX1 = x1 + o1.dx;
      const scaleX = Math.max(0.35, (destX1 - destX0) / w);
      const skewY = (o1.dy - o0.dy) / w;

      const pad = i === slices - 1 ? 0 : 0.9;
      ctx.save();
      ctx.transform(
        scaleX,
        skewY,
        0,
        1,
        destX0 - scaleX * x0,
        o0.dy - skewY * x0,
      );
      ctx.drawImage(
        img,
        x0,
        0,
        w + pad,
        MODEL_SIZE,
        x0,
        0,
        w + pad,
        MODEL_SIZE,
      );
      ctx.restore();
    }
  }

  /**
   * Draw an eye with true sclera clipping for the moving iris, vertical blink squash,
   * descending lash line, and smooth crossfade to the authentic closed-eye stroke.
   */
  drawEye(ctx, side, images, visible, pose, headParallax) {
    const isLeft = side === "left";
    const pivot = isLeft ? PIVOTS.eyeLeft : PIVOTS.eyeRight;
    const scleraImg = images[isLeft ? "eye_left_sclera" : "eye_right_sclera"];
    const irisImg = images[isLeft ? "eye_left_iris" : "eye_right_iris"];
    const lashImg = images[isLeft ? "eye_left_lash" : "eye_right_lash"];
    const closedImg = images[isLeft ? "eye_left_closed" : "eye_right_closed"];
    const happyImg = images[isLeft ? "eye_left_happy" : "eye_right_happy"];

    const showSclera = visible[isLeft ? "eye_left_sclera" : "eye_right_sclera"];
    const showIris = visible[isLeft ? "eye_left_iris" : "eye_right_iris"];
    const showLash = visible[isLeft ? "eye_left_lash" : "eye_right_lash"];
    const showClosed = visible[isLeft ? "eye_left_closed" : "eye_right_closed"];
    const showHappy = visible[isLeft ? "eye_left_happy" : "eye_right_happy"];

    const open = isLeft ? pose.eyeLeftOpen : pose.eyeRightOpen;
    const hx = this.turnX(pose.headX);
    const hy = pose.headY / 30;

    // 2.5D perspective horizontal compression on the eye turning away from camera
    const hxEye = this.turnX(pose.headX, "eye");
    const perspScaleX = isLeft
      ? 1 - Math.max(0, -hxEye) * 0.14 + Math.max(0, hxEye) * 0.03
      : 1 - Math.max(0, hxEye) * 0.14 + Math.max(0, -hxEye) * 0.03;

    const ex = headParallax.eyeX + (isLeft ? -hx * 1.5 : hx * 1.5);
    const ey = headParallax.eyeY;

    const closedAlpha = open < 0.28 ? 1 - open / 0.28 : 0;
    const openAlpha = open < 0.1 ? open / 0.1 : 1;

    ctx.save();
    ctx.translate(pivot.x + ex, pivot.y + ey);
    ctx.scale(perspScaleX, 1);

    // 1. Open eye (sclera + clipped iris) via offscreen canvas
    if (openAlpha > 0.01 && (showSclera || showIris)) {
      const buf = isLeft ? this.eyeCanvasL : this.eyeCanvasR;
      const bctx = isLeft ? this.eyeCtxL : this.eyeCtxR;
      const half = this.eyeBufSize / 2;
      bctx.clearRect(0, 0, this.eyeBufSize, this.eyeBufSize);

      bctx.save();
      bctx.translate(half, half);

      if (showSclera && scleraImg) {
        bctx.globalCompositeOperation = "source-over";
        bctx.drawImage(scleraImg, -pivot.x, -pivot.y);
      }

      if (showIris && irisImg) {
        bctx.save();
        bctx.globalCompositeOperation = showSclera
          ? "source-atop"
          : "source-over";
        const gazeDx = pose.gazeX * 10 + hx * 3.5;
        const gazeDy = -pose.gazeY * 8.5 - hy * 2.5;
        const iScale = pose.extra.irisScale;
        bctx.translate(gazeDx, gazeDy);
        bctx.scale(iScale, iScale);
        bctx.drawImage(irisImg, -pivot.x, -pivot.y);
        bctx.restore();
      }
      wetEye(bctx, side, pose.extra.wetEyes, pose.time);
      cutAboveLid(bctx, side, pose.extra);
      bctx.restore();

      ctx.save();
      ctx.globalAlpha *= openAlpha;
      const squashY = Math.max(0.06, Math.min(1.16, open));
      const dropY = (1 - Math.min(1, open)) * 10;
      ctx.translate(0, dropY);
      ctx.scale(1, squashY);
      ctx.drawImage(buf, -half, -half);
      ctx.restore();
    }

    // 2. Upper eyelash arch descending with blink
    if (showLash && lashImg && openAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha *= openAlpha;
      const closeT = 1 - Math.min(1, open);
      const lashY = closeT * 20 - Math.max(0, open - 1) * 8;
      const lashScaleY = Math.max(0.32, 1 - closeT * 0.62);
      const exprTilt =
        pose.brow < -0.2
          ? (isLeft ? 0.09 : -0.09) * Math.min(1, (-pose.brow - 0.2) / 0.8)
          : 0;
      ctx.translate(0, lashY);
      ctx.rotate(exprTilt);
      ctx.scale(1, lashScaleY);
      ctx.globalAlpha *= lashAlpha(pose.extra);
      placeLid(ctx, side, pose.extra);
      ctx.drawImage(lashImg, -pivot.x, -pivot.y);
      ctx.restore();
    }

    drawLoweredLid(ctx, side, closedImg, pivot, pose.extra, open);

    // 3. Closed eye stroke (authentic happy smiling arc for wink/joy, or gentle closed arc for sleep/blink)
    if (closedAlpha > 0.01) {
      const isSmileWink = pose.extra.smileEye > 0.35 && open < 0.25;
      if (isSmileWink && showHappy && happyImg) {
        ctx.save();
        ctx.globalAlpha *= closedAlpha;
        // Align happy curved eye right over the middle of the eye socket
        ctx.translate(0, 18);
        ctx.drawImage(happyImg, -pivot.x, -pivot.y);
        ctx.restore();
      } else if (showClosed && closedImg) {
        ctx.save();
        ctx.globalAlpha *= closedAlpha;
        if (isSmileWink) {
          ctx.translate(0, -4);
          ctx.scale(1, -0.82);
        }
        ctx.drawImage(closedImg, -pivot.x, -pivot.y);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * Soft anatomical neck/chin fur backing drawn behind scarf collar when head pitches up
   * or rolls strongly, preventing dark gaps between chin and scarf without harsh stroke lines.
   */
  drawNeckBridge(ctx, neckX, neckY) {
    ctx.save();
    // Soft white fur fill matching Nepp-chan's neck + subtle shaded under-chin tone
    const grad = ctx.createLinearGradient(neckX, neckY - 22, neckX, neckY + 34);
    grad.addColorStop(0, "#F4F0EC");
    grad.addColorStop(0.45, "#FAF8F6");
    grad.addColorStop(1, "#EDE8E3");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(neckX, neckY + 12, 62, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /**
   * Strokeless white fur backing behind the right/rear side of the head under the beret,
   * preventing dark background holes when turning Head X/Y to extremes without drawing
   * an artificial ellipse outline across the white back hair.
   */
  drawHeadBackFill(ctx, hx, hy) {
    ctx.save();
    ctx.fillStyle = "#F9F8F6";
    ctx.beginPath();
    // Stretches smoothly from behind face_base right edge into hair_back so no dark sliver opens at Head X=-30
    ctx.ellipse(478 - hx * 5, 286 - hy * 2, 114, 114, 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawSleepZzz(ctx, alpha, time) {
    if (alpha <= 0.02) return;
    ctx.save();
    ctx.font = '700 32px "Hiragino Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.45 + i * 0.33) % 1;
      const x = 190 - p * 58 + Math.sin(p * 6 + i) * 10;
      const y = 310 - p * 115;
      const a = Math.sin(p * Math.PI) * alpha;
      const sc = 0.65 + p * 0.55;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(x, y);
      ctx.scale(sc, sc);
      ctx.lineWidth = 5;
      ctx.strokeStyle = "#4A3832";
      ctx.fillStyle = "#E8F6FA";
      const ch = i % 2 === 0 ? "Z" : "z";
      ctx.strokeText(ch, 0, 0);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // The resting arm and the jointed arm turn about this one point, so the shoulder does not move when they swap.
  shoulderCentre(side, lift, pose, breathLift) {
    if (side === "left") {
      return {
        x: PIVOTS.armLeft.x + pose.bodyZ * 10 - lift * 8,
        y: PIVOTS.armLeft.y + breathLift * 1.1 - lift * 18,
      };
    }
    return {
      x: PIVOTS.armRight.x + pose.bodyZ * 8 + lift * 12,
      y: PIVOTS.armRight.y + breathLift * 1.1 - lift * 22,
    };
  }

  drawArmB(ctx, images, side, lift, sw, pose, sway, breathLift) {
    const j = ARM_B_JOINTS[side];
    const sign = side === "left" ? 1 : -1;
    const base = armBAngles(lift);
    const wave = side === "left" ? pose.armWaveL || 0 : pose.armWaveR || 0;
    const elbow =
      base.elbow + (side === "left" ? pose.elbowL || 0 : pose.elbowR || 0);
    const wrist =
      base.wrist + (side === "left" ? pose.wristL || 0 : pose.wristR || 0);
    const part = (name) => images[`armB_${side}_${name}`];
    ctx.save();
    ctx.globalAlpha *= sw.alphaB;
    const centre = this.shoulderCentre(
      side,
      Math.max(-0.15, Math.min(ARM_B_SHOW_AT, lift)),
      pose,
      breathLift,
    );
    ctx.translate(centre.x, centre.y);
    ctx.rotate(sign * base.shoulder + wave + sway);
    ctx.translate(-j.shoulder.x, -j.shoulder.y);
    // Forearm over the upper arm: the other way round, the upper arm's top outline cuts across a bent elbow
    if (part("upper")) ctx.drawImage(part("upper"), 0, 0);
    ctx.translate(j.elbow.x, j.elbow.y);
    ctx.rotate(sign * Math.max(-0.4, Math.min(2.1, elbow)));
    ctx.translate(-j.elbow.x, -j.elbow.y);
    if (part("fore")) ctx.drawImage(part("fore"), 0, 0);
    ctx.translate(j.wrist.x, j.wrist.y);
    ctx.rotate(sign * Math.max(-0.52, Math.min(0.52, wrist)));
    ctx.translate(-j.wrist.x, -j.wrist.y);
    if (part("hand")) ctx.drawImage(part("hand"), 0, 0);
    ctx.restore();
  }

  // k: buffer pixels per model unit, matched to the screen so the head is not resampled softer than the body.
  paintHeadBuffer(images, visible, pose, headParallax, k) {
    const { x, y, w, h } = HEAD_BUF;
    const bw = Math.ceil(w * k);
    const bh = Math.ceil(h * k);
    if (this.headCanvas.width !== bw || this.headCanvas.height !== bh) {
      this.headCanvas.width = bw;
      this.headCanvas.height = bh;
    }
    const hctx = this.headCtx;
    hctx.setTransform(1, 0, 0, 1, 0, 0);
    hctx.clearRect(0, 0, bw, bh);
    hctx.globalAlpha = 1;
    hctx.setTransform(k, 0, 0, k, -x * k, -y * k);
    this.drawHeadFeatures(hctx, images, visible, pose, headParallax);
    return this.headCanvas;
  }

  // Draws the head buffer through a triangle mesh over the face ellipse; outside it the buffer is drawn unchanged.
  headWarpMove(hx, hy) {
    const W = HEAD_WARP;
    const form = this.headKeyform
      ? headFormAt(hx, hy, { xTurn: this.xTurn, softChin: this.neckFix })
      : () => [0, 0];
    return (x, y) => {
      const u = (x - W.cx) / W.rx;
      const v = (y - W.cy) / W.ry;
      const d = Math.max(0, 1 - u * u - v * v);
      const [fx, fy] = form(x, y);
      return [x + W.ampX * hx * d * d + fx, y - W.ampY * hy * d * d + fy];
    };
  }

  drawWarpedHead(ctx, buf, k, hx, hy) {
    const W = HEAD_WARP;
    const B = HEAD_BUF;
    const move = this.headWarpMove(hx, hy);
    const ex = W.cx - W.rx;
    const ey = W.cy - W.ry;
    const ew = W.rx * 2;
    const eh = W.ry * 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(B.x, B.y, B.w, B.h);
    ctx.rect(ex, ey, ew, eh);
    ctx.clip("evenodd");
    ctx.drawImage(
      buf,
      0,
      0,
      buf.width,
      buf.height,
      B.x,
      B.y,
      buf.width / k,
      buf.height / k,
    );
    ctx.restore();

    // Neighbouring triangles overlap by under a device pixel; clipped edge to edge, the background shows through as hairlines.
    const pad = 0.9 / k;
    const cw = ew / W.cols;
    const ch = eh / W.rows;
    for (let j = 0; j < W.rows; j++) {
      for (let i = 0; i < W.cols; i++) {
        const x0 = ex + i * cw;
        const y0 = ey + j * ch;
        const s = [
          [x0, y0],
          [x0 + cw, y0],
          [x0 + cw, y0 + ch],
          [x0, y0 + ch],
        ];
        const d = s.map(([x, y]) => move(x, y));
        this.drawMeshTriangle(
          ctx,
          buf,
          k,
          [s[0], s[1], s[2]],
          [d[0], d[1], d[2]],
          pad,
        );
        this.drawMeshTriangle(
          ctx,
          buf,
          k,
          [s[0], s[2], s[3]],
          [d[0], d[2], d[3]],
          pad,
        );
      }
    }
  }

  // The neck above the chin line rides with the chin; below it the neck leans and stretches down to where it sits under
  // the scarf. Without this, the chin lifts and slides off a neck that hardly moves.
  drawNeckToChin(ctx, img, ox, oy, hx, hy, warp) {
    const { x: cx, y: top, bottom, followX } = NECK_CHIN;
    let [tx, ty] = [hx * 6, -hy * 4.5];
    if (warp) {
      const [mx, my] = this.headWarpMove(hx, hy)(cx, top);
      tx += mx - cx;
      ty += my - top;
    }
    const [bx, by] = [hx * 4, -hy * 3];
    tx = bx + (tx - bx) * followX;
    const span = bottom - top;
    // Each band overlaps the next by a pixel, so the clip edges between them never leave a see-through line.
    const band = (y0, y1, draw) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, img.width, y1 - y0);
      ctx.clip();
      draw();
      ctx.restore();
    };
    ctx.save();
    ctx.translate(ox, oy);
    band(0, top + ty + 1, () => ctx.drawImage(img, tx, ty));
    band(top + ty, bottom + by + 1, () => {
      // Affine map taking row `top` to (tx, ty) and row `bottom` to (bx, by).
      const shear = (bx - tx) / span;
      const stretch = (by - ty) / span;
      ctx.transform(
        1,
        0,
        shear,
        1 + stretch,
        tx - shear * top,
        ty - stretch * top,
      );
      ctx.drawImage(img, 0, 0);
    });
    band(bottom + by, img.height, () => ctx.drawImage(img, bx, by));
    ctx.restore();
  }

  drawMeshTriangle(ctx, buf, k, s, d, pad) {
    const [[s0x, s0y], [s1x, s1y], [s2x, s2y]] = s;
    const [[d0x, d0y], [d1x, d1y], [d2x, d2y]] = d;
    const ux = s1x - s0x;
    const uy = s1y - s0y;
    const vx = s2x - s0x;
    const vy = s2y - s0y;
    const det = ux * vy - vx * uy;
    const a = ((d1x - d0x) * vy - (d2x - d0x) * uy) / det;
    const c = ((d2x - d0x) * ux - (d1x - d0x) * vx) / det;
    const b = ((d1y - d0y) * vy - (d2y - d0y) * uy) / det;
    const dd = ((d2y - d0y) * ux - (d1y - d0y) * vx) / det;
    const e = d0x - a * s0x - c * s0y;
    const f = d0y - b * s0x - dd * s0y;

    const mx = (d0x + d1x + d2x) / 3;
    const my = (d0y + d1y + d2y) / 3;
    const grow = ([x, y]) => {
      const len = Math.hypot(x - mx, y - my) || 1;
      return [x + ((x - mx) / len) * pad, y + ((y - my) / len) * pad];
    };
    const [g0, g1, g2] = d.map(grow);

    const B = HEAD_BUF;
    const sx = Math.max(0, Math.floor((Math.min(s0x, s1x, s2x) - B.x) * k) - 2);
    const sy = Math.max(0, Math.floor((Math.min(s0y, s1y, s2y) - B.y) * k) - 2);
    const sw = Math.min(
      buf.width - sx,
      Math.ceil((Math.max(s0x, s1x, s2x) - B.x) * k) + 2 - sx,
    );
    const sh = Math.min(
      buf.height - sy,
      Math.ceil((Math.max(s0y, s1y, s2y) - B.y) * k) + 2 - sy,
    );
    if (sw <= 0 || sh <= 0) return;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(g0[0], g0[1]);
    ctx.lineTo(g1[0], g1[1]);
    ctx.lineTo(g2[0], g2[1]);
    ctx.closePath();
    ctx.clip();
    // buffer pixel -> source model point (/k + box origin) -> warped model point (a b c d e f)
    ctx.transform(
      a / k,
      b / k,
      c / k,
      dd / k,
      a * B.x + c * B.y + e,
      b * B.x + dd * B.y + f,
    );
    ctx.drawImage(buf, sx, sy, sw, sh, sx, sy, sw, sh);
    ctx.restore();
  }

  drawMouthRig(ctx, images, shape, hx, headParallax, open) {
    if (!this.lipCols)
      this.lipCols = lipProfiles(images.mouth3_upper, images.mouth3_lower);
    const { x: ax, y: ay } = MOUTH_ANCHOR;
    const { drop, width, fang } = shape;
    const sx = (x) => ax + (x - ax) * width;
    const sy = (y) => ay + (y - ay) * drop;
    const stretch = (c) => {
      c.translate(ax, ay);
      c.scale(width, drop);
      c.translate(-ax, -ay);
    };

    ctx.save();
    ctx.translate(
      PIVOTS.mouth.x + headParallax.mouthX,
      PIVOTS.mouth.y + headParallax.mouthY,
    );
    ctx.scale(1 - Math.abs(hx) * 0.08, 1);
    ctx.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);

    if (open && this.lipCols.length > 1) {
      // Interior and fang only show between the upper lip line and the (dropped) lower lip line.
      ctx.save();
      ctx.beginPath();
      this.lipCols.forEach(([x, upperMid], i) =>
        i ? ctx.lineTo(sx(x), upperMid) : ctx.moveTo(sx(x), upperMid),
      );
      for (let i = this.lipCols.length - 1; i >= 0; i--)
        ctx.lineTo(sx(this.lipCols[i][0]), sy(this.lipCols[i][2]));
      ctx.closePath();
      ctx.clip();
      ctx.save();
      stretch(ctx);
      ctx.drawImage(images.mouth3_inside, 0, 0);
      ctx.restore();
      if (fang > 0.01) {
        ctx.globalAlpha = fang;
        ctx.drawImage(images.mouth3_fang, (391.5 - ax) * (width - 1), 0);
      }
      ctx.restore();

      // Squashing the lower lip thins its line; stacked 1px copies keep it as thick as the upper lip.
      ctx.save();
      const extra = Math.min(2, Math.round(LIP_LINE * (1 - drop) * 0.6));
      for (let k = 0; k <= extra; k++) {
        ctx.save();
        ctx.translate(0, -k);
        stretch(ctx);
        ctx.drawImage(images.mouth3_lower, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    ctx.translate(ax, 0);
    ctx.scale(width, 1);
    ctx.translate(-ax, 0);
    ctx.drawImage(images.mouth3_upper, 0, 0);
    ctx.restore();
  }

  drawHeadFeatures(ctx, images, visible, pose, headParallax) {
    const hx = this.turnX(pose.headX);
    const hy = pose.headY / 30;
    const p = pose.physics;

    // 7a. Blank white Face Base
    if (visible.face_base && images.face_base) {
      ctx.save();
      ctx.translate(
        PIVOTS.head.x + headParallax.faceX,
        PIVOTS.head.y + headParallax.faceY,
      );
      ctx.scale(1 - Math.abs(hx) * 0.04, 1 - Math.abs(hy) * 0.025);
      ctx.translate(-PIVOTS.head.x, -PIVOTS.head.y);
      ctx.drawImage(images.face_base, 0, 0);
      ctx.restore();
    }

    // 7b. Cheeks
    const cheekOpacity = Math.max(0, Math.min(1, pose.cheek));
    if (cheekOpacity > 0.01) {
      const cheekScale = 0.88 + cheekOpacity * 0.24;
      if (visible.cheek_left && images.cheek_left) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, cheekOpacity * 1.15);
        ctx.translate(
          PIVOTS.cheekLeft.x + headParallax.cheekX,
          PIVOTS.cheekLeft.y + headParallax.cheekY,
        );
        ctx.scale(cheekScale, cheekScale);
        ctx.translate(-PIVOTS.cheekLeft.x, -PIVOTS.cheekLeft.y);
        ctx.drawImage(images.cheek_left, 0, 0);
        ctx.restore();
      }
      if (visible.cheek_right && images.cheek_right) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, cheekOpacity * 1.15);
        ctx.translate(
          PIVOTS.cheekRight.x + headParallax.cheekX,
          PIVOTS.cheekRight.y + headParallax.cheekY,
        );
        ctx.scale(cheekScale, cheekScale);
        ctx.translate(-PIVOTS.cheekRight.x, -PIVOTS.cheekRight.y);
        ctx.drawImage(images.cheek_right, 0, 0);
        ctx.restore();
      }
    }

    // 7c. Eyes
    this.drawEye(ctx, "left", images, visible, pose, headParallax);
    this.drawEye(ctx, "right", images, visible, pose, headParallax);

    // 7d. Nose
    if (visible.nose && images.nose) {
      ctx.save();
      ctx.translate(headParallax.noseX, headParallax.noseY);
      ctx.drawImage(images.nose, 0, 0);
      ctx.restore();
    }

    // 7e. Mouth (closed :3, pout "3", or 5-vowel AIUEO lip-sync morphing!)
    const lip = pose.lipSync || {
      vowel: "closed",
      open: pose.mouthOpen,
      weights: { a: pose.mouthOpen > 0.04 ? 1 : 0, i: 0, u: 0, e: 0, o: 0 },
    };
    const openW = Math.max(pose.mouthOpen, lip.open || 0);
    // The pout and the closed mouth are different shapes; cross-faded, both show at once as a double mouth.
    const poutW = pose.extra.poutMouth >= 0.5 && openW < 0.1 ? 1 : 0;
    const closedW = Math.max(0, (1 - poutW) * (1 - Math.min(1, openW * 4.5)));

    const rigParts = [
      "mouth3_upper",
      "mouth3_lower",
      "mouth3_inside",
      "mouth3_fang",
    ];
    const useMouthRig =
      this.mouthRig && rigParts.every((id) => images[id] && visible[id]);
    if (useMouthRig && poutW === 0) {
      // One mouth for every state: closed is the upper lip alone, opening drops the lower lip from it, so no
      // frame shows two mouths fading into each other.
      const weights = { ...lip.weights };
      if (Object.values(weights).every((w) => !w))
        weights[pose.extra.defaultVowel || "a"] = 1;
      const shape = mouthShape(openW, weights);
      const frown = pose.extra.mouthFrown ?? 0;
      if (frown > 0.01) {
        this.lipCols ??= lipProfiles(images.mouth3_upper, images.mouth3_lower);
        const lips = frownLips(this.lipCols, shape, pose.extra, pose.time);
        drawFrownMouth(
          ctx,
          images.mouth3_inside,
          lips,
          hx,
          headParallax,
          openW > 0.02,
        );
      } else
        this.drawMouthRig(ctx, images, shape, hx, headParallax, openW > 0.02);
    }

    if (
      !useMouthRig &&
      visible.mouth_closed &&
      images.mouth_closed &&
      closedW > 0.01
    ) {
      ctx.save();
      ctx.globalAlpha = closedW;
      ctx.translate(
        PIVOTS.mouth.x + headParallax.mouthX,
        PIVOTS.mouth.y + headParallax.mouthY,
      );
      ctx.scale(1 - Math.abs(hx) * 0.08, 1);
      ctx.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);
      ctx.drawImage(images.mouth_closed, 0, 0);
      ctx.restore();
    }

    if (visible.mouth_pout && images.mouth_pout && poutW > 0.01) {
      ctx.save();
      ctx.globalAlpha = poutW;
      ctx.translate(
        PIVOTS.mouth.x + headParallax.mouthX,
        PIVOTS.mouth.y + headParallax.mouthY,
      );
      ctx.scale(1 - Math.abs(hx) * 0.06, 1);
      ctx.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);
      ctx.drawImage(images.mouth_pout, 0, 0);
      ctx.restore();
    }

    if (openW > 0.04) {
      const openAlpha = Math.min(1, (openW - 0.04) / 0.14);
      // Normalize 5 vowel weights (fallback to expression defaultVowel or 'a')
      const wMap = { ...lip.weights };
      let sumW =
        (wMap.a || 0) +
        (wMap.i || 0) +
        (wMap.u || 0) +
        (wMap.e || 0) +
        (wMap.o || 0);
      if (sumW < 0.01) {
        const fb = pose.extra.defaultVowel || "a";
        wMap[fb] = 1;
        sumW = 1;
      }

      // Per-vowel elastic scale curves (prefer Nano Banana generated i/u/e when enabled)
      const vowelDefs = [
        {
          key: "a",
          id: "mouth_a",
          fallbackId: "mouth_open",
          sx: 0.84 + openW * 0.22,
          sy: 0.34 + openW * 0.74,
          dx: 0,
          dy: 0,
        },
        {
          key: "i",
          id: "mouth_i_gen",
          fallbackId: "mouth_i",
          sx: 0.86 + openW * 0.18,
          sy: 0.62 + openW * 0.45,
          dx: 0,
          dy: 0,
        },
        {
          key: "u",
          id: "mouth_u_gen",
          fallbackId: "mouth_u",
          sx: 0.6 + openW * 0.18,
          sy: 0.6 + openW * 0.18,
          dx: -4,
          dy: 1,
        },
        {
          key: "e",
          id: "mouth_e_gen",
          fallbackId: "mouth_e",
          sx: 0.9 + openW * 0.2,
          sy: 0.56 + openW * 0.54,
          dx: 0,
          dy: -2,
        },
        {
          key: "o",
          id: "mouth_o",
          fallbackId: "mouth_open",
          sx: 0.86 + openW * 0.24,
          sy: 0.55 + openW * 0.58,
          dx: 0,
          dy: 0,
        },
      ];

      for (const vd of useMouthRig ? [] : vowelDefs) {
        const w = (wMap[vd.key] || 0) / sumW;
        if (w < 0.02) continue;
        const usePrimary = Boolean(images[vd.id] && visible[vd.id]);
        const partId = usePrimary ? vd.id : vd.fallbackId;
        if (!visible[partId] || !images[partId]) continue;

        ctx.save();
        ctx.globalAlpha = openAlpha * w;
        const sx =
          (usePrimary ? vd.sx : 0.88 + openW * 0.18) *
          (1 - Math.abs(hx) * 0.08);
        const sy = usePrimary ? vd.sy : 0.55 + openW * 0.5;
        ctx.translate(
          PIVOTS.mouth.x + headParallax.mouthX + (usePrimary ? vd.dx : 0),
          PIVOTS.mouth.y + headParallax.mouthY - 2 + (usePrimary ? vd.dy : 0),
        );
        ctx.scale(sx, sy);
        ctx.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);
        ctx.drawImage(images[partId], 0, 0);
        ctx.restore();
      }
    }

    // 7f-0. Hairline / Crown Backing (R2 hidden scalp fill tucked strictly under beret rim)
    if (visible.hair_crown_fill && images.hair_crown_fill) {
      ctx.save();
      ctx.translate(
        PIVOTS.hairFront.x + headParallax.hairFrontX * 0.85,
        PIVOTS.hairFront.y + headParallax.hairFrontY * 0.9 - 18,
      );
      ctx.rotate(Math.tanh(p.hairFront * 0.03) * 0.04);
      ctx.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
      ctx.drawImage(images.hair_crown_fill, 0, 0);
      ctx.restore();
    }

    // 7f-1. Center-Only Front Bangs (R3 zero overlap with left/right side hair!)
    if (visible.hair_front_center && images.hair_front_center) {
      const bangs =
        this.bangFix &&
        visible.hair_front_center_noline &&
        images.hair_front_center_noline
          ? images.hair_front_center_noline
          : images.hair_front_center;
      ctx.save();
      ctx.translate(
        PIVOTS.hairFront.x + headParallax.hairFrontX,
        PIVOTS.hairFront.y + headParallax.hairFrontY,
      );
      ctx.rotate(Math.tanh(p.hairFront * 0.08) * 0.09);
      ctx.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
      this.drawVerticalBent(
        ctx,
        bangs,
        116,
        284,
        p.hairFront * 17 + pose.wind * 14,
        3.5 + Math.abs(pose.wind) * 4.5,
        pose.time * 5.6,
        40,
        p.hairFrontTip * 20,
      );
      ctx.restore();
    }

    // 7f-2. Clean Front Bangs (R2 optional toggle in layer panel)
    if (visible.hair_front_clean && images.hair_front_clean) {
      ctx.save();
      ctx.translate(
        PIVOTS.hairFront.x + headParallax.hairFrontX,
        PIVOTS.hairFront.y + headParallax.hairFrontY,
      );
      ctx.rotate(Math.tanh(p.hairFront * 0.08) * 0.09);
      ctx.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
      this.drawVerticalBent(
        ctx,
        images.hair_front_clean,
        114,
        322,
        p.hairFront * 17 + pose.wind * 14,
        3.5 + Math.abs(pose.wind) * 4.5,
        pose.time * 5.6,
        40,
      );
      ctx.restore();
    }

    // 7f-2. Legacy Front Bangs (optional toggle in layer panel)
    if (visible.hair_front && images.hair_front) {
      ctx.save();
      ctx.translate(
        PIVOTS.hairFront.x + headParallax.hairFrontX,
        PIVOTS.hairFront.y + headParallax.hairFrontY,
      );
      ctx.rotate(Math.tanh(p.hairFront * 0.07) * 0.08);
      ctx.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
      this.drawVerticalBent(
        ctx,
        images.hair_front,
        125,
        428,
        p.hairFront * 16 + pose.wind * 13,
        3.5 + Math.abs(pose.wind) * 4.5,
        pose.time * 5.6,
        40,
      );
      ctx.restore();
    }

    // 7g. Eyebrows
    const browAlpha = pose.extra.browVisible;
    if (browAlpha > 0.02) {
      const bVal = pose.brow;
      const browDy = -bVal * 12;
      const browTurn = bVal * 0.28 + (pose.extra.browTilt ?? 0);
      if (visible.eyebrow_left && images.eyebrow_left) {
        ctx.save();
        ctx.globalAlpha = browAlpha;
        ctx.translate(
          PIVOTS.browLeft.x + headParallax.browX,
          PIVOTS.browLeft.y + headParallax.browY + browDy,
        );
        ctx.rotate(-browTurn);
        ctx.translate(-PIVOTS.browLeft.x, -PIVOTS.browLeft.y);
        ctx.drawImage(images.eyebrow_left, 0, 0);
        ctx.restore();
      }
      if (visible.eyebrow_right && images.eyebrow_right) {
        ctx.save();
        ctx.globalAlpha = browAlpha;
        ctx.translate(
          PIVOTS.browRight.x + headParallax.browX,
          PIVOTS.browRight.y + headParallax.browY + browDy,
        );
        ctx.rotate(browTurn);
        ctx.translate(-PIVOTS.browRight.x, -PIVOTS.browRight.y);
        ctx.drawImage(images.eyebrow_right, 0, 0);
        ctx.restore();
      }
    }

    // 7h. Side Hair Left & Right (continuous C1 affine bend — zero sawtooth!)
    if (visible.hair_side_left && images.hair_side_left) {
      ctx.save();
      ctx.translate(
        PIVOTS.hairSideLeft.x + headParallax.hairSideLeftX,
        PIVOTS.hairSideLeft.y + headParallax.hairSideY,
      );
      ctx.rotate(Math.tanh(p.hairSideL * 0.13) * 0.15);
      ctx.translate(-PIVOTS.hairSideLeft.x, -PIVOTS.hairSideLeft.y);
      this.drawVerticalBent(
        ctx,
        images.hair_side_left,
        138,
        322,
        p.hairSideL * 19 + pose.wind * 15,
        3.5 + Math.abs(pose.wind) * 5,
        pose.time * 6.0,
        36,
        p.hairSideLTip * 24,
      );
      ctx.restore();
    }

    if (visible.hair_side_right && images.hair_side_right) {
      ctx.save();
      ctx.translate(
        PIVOTS.hairSideRight.x + headParallax.hairSideRightX,
        PIVOTS.hairSideRight.y + headParallax.hairSideY,
      );
      ctx.rotate(Math.tanh(p.hairSideR * 0.14) * 0.16);
      ctx.translate(-PIVOTS.hairSideRight.x, -PIVOTS.hairSideRight.y);
      this.drawVerticalBent(
        ctx,
        images.hair_side_right,
        174,
        428,
        p.hairSideR * 22 + pose.wind * 17,
        4 + Math.abs(pose.wind) * 5.5,
        pose.time * 5.4 + 0.6,
        40,
        p.hairSideRTip * 26,
      );
      ctx.restore();
    }

    drawMoodMarks(ctx, pose, hx, headParallax);
  }

  // Where a point of the face part ends up in the body's space: part parallax, face warp, then the head transform.
  faceToBody(hx, hy, headParallax, warp, headAt) {
    const move = warp ? this.headWarpMove(hx, hy) : (x, y) => [x, y];
    const { head, neck } = PIVOTS;
    const cos = Math.cos(headAt.angle);
    const sin = Math.sin(headAt.angle);
    return ([x, y]) => {
      const [wx, wy] = move(
        head.x + headParallax.faceX + (x - head.x) * (1 - Math.abs(hx) * 0.04),
        head.y + headParallax.faceY + (y - head.y) * (1 - Math.abs(hy) * 0.025),
      );
      const dx = wx - neck.x;
      const dy = wy - neck.y;
      return [headAt.x + dx * cos - dy * sin, headAt.y + dx * sin + dy * cos];
    };
  }

  render(images, visible, pose, camera) {
    if (this.pendingSize || this.dpr !== currentDpr()) this.resize();
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const baseScale = Math.min(this.viewW / 940, this.viewH / 1040) * 0.94;
    const scale = baseScale * camera.zoom;
    const cx = this.viewW * 0.5 + camera.panX;
    const cy = this.viewH * 0.5 + camera.panY;

    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-465, -515);

    const p = pose.physics;
    const hx = this.turnX(pose.headX); // -1..1
    const hy = pose.headY / 30; // -1..1
    const hzRad = (pose.headZ * Math.PI) / 180;

    const bodyLeanAngle = pose.bodyX * 0.085;
    const bodyShiftX = pose.bodyX * 26;
    const bodyTwistScaleX = 1 - Math.abs(pose.bodyZ) * 0.065;
    const bodyTwistShear = pose.bodyZ * 0.055;
    const breathLift = -pose.breathAmt * 6.5;
    const squashX = 1 - pose.squash * 0.65 + pose.breathAmt * 0.012;
    const squashY = 1 + pose.squash + pose.breathAmt * 0.014;

    ctx.save();
    // Subtle ground contact shadow beneath feet
    ctx.save();
    const shadowScale = Math.max(0.55, 1 + pose.hopY / 220);
    ctx.translate(PIVOTS.feet.x + bodyShiftX * 0.35, 1002);
    ctx.scale(shadowScale, 1);
    const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 195);
    grad.addColorStop(0, "rgba(0, 0, 0, 0.28)");
    grad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 195, 32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Apply body root transform around feet pivot
    ctx.translate(PIVOTS.feet.x + bodyShiftX, PIVOTS.feet.y + pose.hopY);
    ctx.rotate(bodyLeanAngle);
    ctx.scale(squashX, squashY);
    ctx.translate(-PIVOTS.feet.x, -PIVOTS.feet.y);

    // ---------------------------------------------------------
    // 1. TAIL (continuous affine-sheared mesh bend — ZERO cracks!)
    // ---------------------------------------------------------
    if (visible.tail && images.tail) {
      ctx.save();
      ctx.translate(PIVOTS.tail.x + pose.bodyZ * -10, PIVOTS.tail.y);
      ctx.rotate(Math.tanh(p.tail * 0.2) * 0.22 - pose.bodyZ * 0.09);
      ctx.translate(-PIVOTS.tail.x, -PIVOTS.tail.y);
      this.drawBentTail(
        ctx,
        images.tail,
        545,
        808,
        -p.tail * 22,
        p.tail * 18 + pose.wind * 16,
        7 + Math.abs(pose.wind) * 7,
        pose.time * 4.2,
        44,
      );
      ctx.restore();
    }

    const warpOn =
      this.headWarp && (Math.abs(hx) > 0.004 || Math.abs(hy) > 0.004);
    const neckLift = breathLift * 1.15;
    const neckX = PIVOTS.neck.x + pose.bodyZ * 10;
    const neckY = PIVOTS.neck.y + neckLift + (pose.extra.headSink ?? 0);
    const earDroop = pose.extra.earDroop ?? 0;
    const headAt = {
      x: neckX + hx * 6,
      y: neckY - hy * 4.5,
      angle: hzRad + pose.bodyZ * 0.06,
    };
    const headParallax = headParallaxFor(
      hx,
      hy,
      warpOn ? HEAD_WARP.parallaxKeep : 1,
      this.xTurn ? RIGHT_HAIR_FOLLOW : 0,
    );
    const toBody = this.faceToBody(hx, hy, headParallax, warpOn, headAt);
    const drop = chinDrop(toBody, neckLift);
    const follow = scarfFollow(drop, hzRad);

    const applyHeadTransform = () => {
      ctx.translate(headAt.x, headAt.y);
      ctx.rotate(headAt.angle);
      ctx.translate(-PIVOTS.neck.x, -PIVOTS.neck.y);
    };

    // ---------------------------------------------------------
    // 2. HAIR BACK & LEFT EAR (tucked parallax — no dark gap or floating ear!)
    // ---------------------------------------------------------
    ctx.save();
    applyHeadTransform();

    if (this.backHair && visible.hair_back_base && images.hair_back_base) {
      ctx.save();
      ctx.translate(-hx * 5, -hy * 2);
      ctx.drawImage(images.hair_back_base, 0, 0);
      ctx.restore();
    } else if (visible.face_base && visible.hair_back) {
      this.drawHeadBackFill(ctx, hx, hy);
    }

    if (visible.hair_back && images.hair_back) {
      ctx.save();
      // Keep back hair closely tethered to cranium so Head X=-30 / Y=+30 never tears a hole
      ctx.translate(-hx * 3.5, hy * 2.5);
      ctx.translate(PIVOTS.hairBack.x, PIVOTS.hairBack.y);
      ctx.rotate(Math.tanh(p.hairBack * 0.12) * 0.14);
      ctx.translate(-PIVOTS.hairBack.x, -PIVOTS.hairBack.y);
      this.drawVerticalBent(
        ctx,
        images.hair_back,
        215,
        398,
        p.hairBack * 16 + pose.wind * 12,
        3.5 + Math.abs(pose.wind) * 4.5,
        pose.time * 5.0,
        36,
        p.hairBackTip * 20,
      );
      ctx.restore();
    }

    if (visible.ear_left && images.ear_left) {
      ctx.save();
      // Gentle trailing parallax so ear stays firmly rooted on the left head contour at Head X=+30
      ctx.translate(hx * 1.5, -hy * 1.5);
      ctx.translate(PIVOTS.earLeft.x, PIVOTS.earLeft.y + earDroop * 30);
      ctx.rotate(Math.tanh(p.ear * 0.2) * 0.2 - hy * 0.05 - earDroop);
      ctx.translate(-PIVOTS.earLeft.x, -PIVOTS.earLeft.y);
      ctx.drawImage(images.ear_left, 0, 0);
      ctx.restore();
    }

    if (this.backHair && visible.ear_right && images.ear_right) {
      ctx.save();
      ctx.translate(hx * 1.5, -hy * 1.5);
      ctx.translate(PIVOTS.earRight.x, PIVOTS.earRight.y + earDroop * 30);
      ctx.rotate(-Math.tanh(p.ear * 0.2) * 0.2 + hy * 0.05 + earDroop);
      ctx.translate(-PIVOTS.earRight.x, -PIVOTS.earRight.y);
      ctx.drawImage(images.ear_right, 0, 0);
      ctx.restore();
    }

    ctx.restore();

    const hasArmB = (side) =>
      ["upper", "fore", "hand"].every(
        (n) => visible[`armB_${side}_${n}`] && images[`armB_${side}_${n}`],
      );
    const armSwitch = (side) => {
      const sw = side === "left" ? pose.armSwitchL : pose.armSwitchR;
      return hasArmB(side) && sw ? sw : { alphaA: 1, alphaB: 0 };
    };
    const swL = armSwitch("left");
    const swR = armSwitch("right");
    // The right shoulder is on the near side, like the resting right arm, so a right arm raised alone is drawn in front
    // of the body. Raised together, both arms stay behind it.
    const rightFront = swR.alphaB > 0.01 && swL.alphaB <= 0.01;
    const drawRightArmB = () => {
      const sway = Math.tanh(p.armR * 0.14) * 0.14 - pose.breathAmt * 0.03;
      this.drawArmB(
        ctx,
        images,
        "right",
        pose.armRaiseR,
        swR,
        pose,
        sway,
        breathLift,
      );
    };

    if (swL.alphaB > 0.01 || (swR.alphaB > 0.01 && !rightFront)) {
      ctx.save();
      ctx.translate(PIVOTS.waist.x, PIVOTS.waist.y);
      ctx.transform(bodyTwistScaleX, 0, bodyTwistShear, 1, 0, 0);
      ctx.translate(-PIVOTS.waist.x, -PIVOTS.waist.y);
      if (swL.alphaB > 0.01) {
        const sway = Math.tanh(p.armL * 0.14) * 0.14 + pose.breathAmt * 0.03;
        this.drawArmB(
          ctx,
          images,
          "left",
          pose.armRaiseL,
          swL,
          pose,
          sway,
          breathLift,
        );
      }
      if (swR.alphaB > 0.01 && !rightFront) drawRightArmB();
      ctx.restore();
    }

    // ---------------------------------------------------------
    // 3. BODY & LEGS (waist twist + breathing expansion)
    // ---------------------------------------------------------
    if (visible.body_legs && images.body_legs) {
      ctx.save();
      ctx.translate(PIVOTS.waist.x, PIVOTS.waist.y);
      ctx.transform(bodyTwistScaleX, 0, bodyTwistShear, 1, 0, 0);
      ctx.translate(-PIVOTS.waist.x, -PIVOTS.waist.y);
      ctx.drawImage(images.body_legs, 0, 0);
      ctx.restore();
    }

    const applyBodyTwist = () => {
      ctx.translate(PIVOTS.waist.x, PIVOTS.waist.y);
      ctx.transform(bodyTwistScaleX, 0, bodyTwistShear, 1, 0, 0);
      ctx.translate(-PIVOTS.waist.x, -PIVOTS.waist.y);
    };

    // Upper torso group (neck bridge + scarf + arms)
    ctx.save();
    applyBodyTwist();

    // Subtle neck fur bridge under scarf collar (hides chin-scarf slit at Head Y=+30 / Z=+30)
    if (this.backHair && this.neckFix && visible.neck && images.neck) {
      this.drawNeckToChin(
        ctx,
        images.neck,
        neckX - PIVOTS.neck.x,
        neckY - PIVOTS.neck.y,
        hx,
        hy,
        warpOn,
      );
    } else if (this.backHair && visible.neck && images.neck) {
      ctx.save();
      ctx.translate(
        neckX + hx * 4 - PIVOTS.neck.x,
        neckY - hy * 3 - PIVOTS.neck.y,
      );
      ctx.drawImage(images.neck, 0, 0);
      ctx.restore();
    } else if (visible.face_base && visible.body_legs) {
      this.drawNeckBridge(ctx, neckX + hx * 4, neckY - hy * 3);
    }

    // Smoothly blend from resting downward arms -> raised Banzai/Surprise paw-pad arms
    const hasRaisedArms =
      (visible.arm_left_raised && images.arm_left_raised) ||
      (visible.arm_right_raised && images.arm_right_raised);
    const hasMidArms =
      (visible.arm_left_mid && images.arm_left_mid) ||
      (visible.arm_right_mid && images.arm_right_mid);
    const step = (x) => {
      const t = Math.max(0, Math.min(1, x));
      return t * t * (3 - 2 * t);
    };
    const armBlend = (raise) => {
      const lift = Math.max(-0.15, Math.min(1.0, raise));
      const midSmooth = hasMidArms && lift >= MID_ARM_FROM ? 1 : 0;
      const raisedFrom = hasMidArms ? MID_ARM_TO : MID_ARM_FROM;
      const raisedSmooth = hasRaisedArms && lift >= raisedFrom ? 1 : 0;
      const midAlpha = midSmooth * (1 - raisedSmooth);
      const midRot =
        -0.3 + step((lift - MID_ARM_FROM) / (MID_ARM_TO - MID_ARM_FROM)) * 0.65;
      return {
        lift,
        raisedSmooth,
        midAlpha,
        midRot,
        restAlpha: 1 - (hasMidArms ? midSmooth : raisedSmooth),
      };
    };
    const restOnly = (raise, sw) => ({
      lift: Math.max(-0.15, Math.min(ARM_B_SHOW_AT, raise)),
      raisedSmooth: 0,
      midAlpha: 0,
      midRot: 0,
      restAlpha: sw.alphaA,
    });
    const armL = hasArmB("left")
      ? restOnly(pose.armRaiseL, swL)
      : armBlend(pose.armRaiseL);
    const armR = hasArmB("right")
      ? restOnly(pose.armRaiseR, swR)
      : armBlend(pose.armRaiseR);

    // ---------------------------------------------------------
    // 4a. RAISED BANZAI / SURPRISE ARMS (with cute paw pads!)
    // ---------------------------------------------------------
    if (
      armL.raisedSmooth > 0.01 &&
      visible.arm_left_raised &&
      images.arm_left_raised
    ) {
      ctx.save();
      ctx.globalAlpha *= armL.raisedSmooth;
      const rot =
        -(1 - armL.raisedSmooth) * 0.22 +
        Math.tanh(p.armL * 0.14) * 0.14 +
        pose.breathAmt * 0.03 +
        (pose.armWaveL || 0);
      // Tuck outlineless white shoulder base cleanly into left torso
      ctx.translate(
        332 + pose.bodyZ * 8,
        540 + breathLift * 1.1 - armL.lift * 8,
      );
      ctx.rotate(rot);
      ctx.translate(-332, -540);
      ctx.drawImage(images.arm_left_raised, 18, 0);
      ctx.restore();
    }
    if (
      armR.raisedSmooth > 0.01 &&
      visible.arm_right_raised &&
      images.arm_right_raised
    ) {
      ctx.save();
      ctx.globalAlpha *= armR.raisedSmooth;
      const rot =
        (1 - armR.raisedSmooth) * 0.22 +
        Math.tanh(p.armR * 0.14) * 0.14 -
        pose.breathAmt * 0.03 +
        (pose.armWaveR || 0);
      // Tuck outlineless white shoulder base cleanly into right torso
      ctx.translate(
        486 + pose.bodyZ * 8,
        544 + breathLift * 1.1 - armR.lift * 8,
      );
      ctx.rotate(rot);
      ctx.translate(-486, -544);
      ctx.drawImage(images.arm_right_raised, -24, 0);
      ctx.restore();
    }

    if (armL.midAlpha > 0.01 && visible.arm_left_mid && images.arm_left_mid) {
      ctx.save();
      ctx.globalAlpha *= armL.midAlpha;
      const rot =
        armL.midRot +
        Math.tanh(p.armL * 0.14) * 0.14 +
        pose.breathAmt * 0.03 +
        (pose.armWaveL || 0);
      ctx.translate(305 + pose.bodyZ * 8, 540 + breathLift * 1.1);
      ctx.rotate(rot);
      ctx.translate(-305, -540);
      ctx.drawImage(images.arm_left_mid, 0, 0);
      ctx.restore();
    }
    if (armR.midAlpha > 0.01 && visible.arm_right_mid && images.arm_right_mid) {
      ctx.save();
      ctx.globalAlpha *= armR.midAlpha;
      const rot =
        -armR.midRot +
        Math.tanh(p.armR * 0.14) * 0.14 -
        pose.breathAmt * 0.03 +
        (pose.armWaveR || 0);
      ctx.translate(520 + pose.bodyZ * 8, 540 + breathLift * 1.1);
      ctx.rotate(rot);
      ctx.translate(-520, -540);
      ctx.drawImage(images.arm_right_mid, 0, 0);
      ctx.restore();
    }

    // ---------------------------------------------------------
    // 4b. LEFT ARM SEAMLESS (R3 outlineless chest-blended shoulder) & R2 full fallback
    // ---------------------------------------------------------
    if (armL.restAlpha > 0.01) {
      for (const armId of ["arm_left_seamless", "arm_left_full"]) {
        if (visible[armId] && images[armId]) {
          ctx.save();
          ctx.globalAlpha *= armL.restAlpha;
          const rot =
            armL.lift * 0.44 +
            Math.tanh(p.armL * 0.12) * 0.12 +
            pose.breathAmt * 0.03;
          const centre = this.shoulderCentre(
            "left",
            armL.lift,
            pose,
            breathLift,
          );
          ctx.translate(centre.x, centre.y);
          ctx.rotate(rot);
          ctx.translate(-PIVOTS.armLeft.x, -PIVOTS.armLeft.y);
          ctx.drawImage(images[armId], 0, 0);
          ctx.restore();
        }
      }
    }

    // Behind the scarf tail like the left arm: in front of it, the paw covers the tail's end.
    if (
      armR.restAlpha > 0.01 &&
      visible.arm_right_full &&
      images.arm_right_full
    ) {
      ctx.save();
      ctx.globalAlpha *= armR.restAlpha;
      const rot =
        -armR.lift * 0.44 +
        Math.tanh(p.armR * 0.12) * 0.12 -
        pose.breathAmt * 0.03;
      const centre = this.shoulderCentre("right", armR.lift, pose, breathLift);
      ctx.translate(centre.x, centre.y);
      ctx.rotate(rot);
      ctx.translate(-PIVOTS.armRight.x, -PIVOTS.armRight.y);
      ctx.drawImage(images.arm_right_full, 0, 0);
      ctx.restore();
    }
    if (rightFront) drawRightArmB();

    // ---------------------------------------------------------
    // 4c. SCARF TAIL (continuous C1 affine bend — zero sawtooth!)
    // ---------------------------------------------------------
    if (visible.scarf_tail && images.scarf_tail) {
      ctx.save();
      ctx.translate(
        PIVOTS.scarfTail.x + pose.bodyZ * 10,
        PIVOTS.scarfTail.y + breathLift + follow.tailY,
      );
      ctx.rotate(Math.tanh(p.scarfTail * 0.24) * 0.28 + pose.bodyZ * 0.08);
      ctx.translate(-PIVOTS.scarfTail.x, -PIVOTS.scarfTail.y);
      this.drawVerticalBent(
        ctx,
        images.scarf_tail,
        486,
        652,
        p.scarfTail * 22 + pose.wind * 18,
        4 + Math.abs(pose.wind) * 6,
        pose.time * 5.8,
        36,
      );
      ctx.restore();
    }

    // ---------------------------------------------------------
    // 5. LEGACY LEFT ARM + RIGHT ARM (R2 full & legacy)
    // ---------------------------------------------------------
    if (armL.restAlpha > 0.01 && visible.arm_left && images.arm_left) {
      ctx.save();
      ctx.globalAlpha *= armL.restAlpha;
      const tuckX = armL.lift * 8;
      const liftY = -armL.lift * 16;
      const rot =
        armL.lift * 0.28 +
        Math.tanh(p.armL * 0.12) * 0.12 +
        pose.breathAmt * 0.03;
      ctx.translate(
        318 + pose.bodyZ * 10 + tuckX,
        506 + breathLift * 1.1 + liftY,
      );
      ctx.rotate(rot);
      ctx.translate(-318, -506);
      ctx.drawImage(images.arm_left, 0, 0);
      ctx.restore();
    }

    if (armR.restAlpha > 0.01 && visible.arm_right && images.arm_right) {
      ctx.save();
      ctx.globalAlpha *= armR.restAlpha;
      const shiftX = armR.lift * 10;
      const liftY = -armR.lift * 20;
      const rot =
        -armR.lift * 0.34 +
        Math.tanh(p.armR * 0.12) * 0.12 -
        pose.breathAmt * 0.03;
      ctx.translate(
        486 + pose.bodyZ * 8 + shiftX,
        506 + breathLift * 1.1 + liftY,
      );
      ctx.rotate(rot);
      ctx.translate(-486, -506);
      ctx.drawImage(images.arm_right, 0, 0);
      ctx.restore();
    }

    // ---------------------------------------------------------
    // 6. SCARF COLLAR (neck wrap)
    // ---------------------------------------------------------
    const drawCollar = (img) => {
      ctx.save();
      applyBodyTwist();
      ctx.translate(
        PIVOTS.scarfCollar.x + hx * 5 + pose.bodyZ * 8,
        PIVOTS.scarfCollar.y + breathLift - hy * 2 + follow.y,
      );
      ctx.rotate(hzRad * 0.25 + follow.rotate);
      ctx.scale(1 + pose.breathAmt * 0.015, 1 + pose.breathAmt * 0.01);
      ctx.translate(-PIVOTS.scarfCollar.x, -PIVOTS.scarfCollar.y);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    };
    const collarVisible = visible.scarf_collar && images.scarf_collar;

    ctx.restore(); // end upper torso group

    const chinVisible = visible.face_base && images.neck_strip;
    if (chinVisible) drawNeckStrip(ctx, images.neck_strip, toBody);
    if (collarVisible) {
      drawCollar(images.scarf_collar);
      if (chinVisible)
        drawScarfShade(ctx, toBody, drop, () => drawCollar(images.scarf_shade));
    }

    // ---------------------------------------------------------
    // 7. HEAD GROUP (Face, Cheeks, Eyes, Nose, Mouth, Brows, Hair, Beret)
    // ---------------------------------------------------------
    ctx.save();
    applyHeadTransform();
    if (warpOn) {
      const k = Math.min(3, scale * this.dpr);
      this.drawWarpedHead(
        ctx,
        this.paintHeadBuffer(images, visible, pose, headParallax, k),
        k,
        hx,
        hy,
      );
    } else {
      this.drawHeadFeatures(ctx, images, visible, pose, headParallax);
    }

    // 7i. Beret Hat
    if (visible.beret && images.beret) {
      ctx.save();
      const bBounce = Math.max(-0.1, Math.min(0.1, p.beretBounce * 0.07));
      ctx.translate(
        PIVOTS.beret.x + headParallax.beretX + Math.tanh(p.beret * 0.4) * 6,
        PIVOTS.beret.y +
          headParallax.beretY +
          Math.tanh(p.beretBounce * 0.5) * 7,
      );
      ctx.rotate(Math.tanh(p.beret * 0.08) * 0.08 + pose.wind * 0.025);
      ctx.scale(1 - bBounce * 0.5, 1 + bBounce);
      ctx.translate(-PIVOTS.beret.x, -PIVOTS.beret.y);
      ctx.drawImage(images.beret, 0, 0);
      ctx.restore();
    }

    // 7j. Sleepy Zzz particles
    this.drawSleepZzz(ctx, pose.extra.sleepZzz, pose.time);

    ctx.restore(); // end head group
    if (collarVisible && chinVisible)
      drawJawLine(ctx, toBody, () => drawCollar(images.scarf_line));
    ctx.restore(); // end body root
    ctx.restore(); // end viewport transform
  }
}
