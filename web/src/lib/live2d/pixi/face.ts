import type { Texture } from "pixi.js";
import { clamp } from "../clamp";
import {
  cutAboveLid,
  drawLoweredLid,
  lashAlpha,
  placeLid,
  wetEye,
} from "../rig/eye-mood";
import { drawFrownMouth, frownLips } from "../rig/frown-mouth";
import { drawMoodMarks } from "../rig/mood-marks";
import {
  LIP_LINE,
  type lipProfiles,
  MOUTH_ANCHOR,
  mouthShape,
} from "../rig/mouth-rig";
import { PIVOTS } from "../rig/rig-config";
import { rectOf, verticalBend } from "./meshes";
import { PaintBuffer } from "./paintBuffer";
import type { Painter } from "./painter";
import { around } from "./placement";
import { type Pose, SIDES, type Side, type Stance } from "./stance";

type MouthShape = ReturnType<typeof mouthShape>;

// 目の部品を描き込む範囲。目がいちばん大きく開いても収まる
const EYE_BUF = 80;
const EYES = {
  left: { sign: 1, pivot: PIVOTS.eyeLeft },
  right: { sign: -1, pivot: PIVOTS.eyeRight },
};
const FANG_X = 391.5;
const SIDE_HAIR = {
  left: {
    pivot: PIVOTS.hairSideLeft,
    spring: "hairSideL",
    shift: "hairSideLeftX",
    turn: { rate: 0.13, max: 0.15 },
    bend: 19,
    wind: 15,
    wave: { base: 3.5, wind: 5, speed: 6, phase: 0 },
    tip: 24,
  },
  right: {
    pivot: PIVOTS.hairSideRight,
    spring: "hairSideR",
    shift: "hairSideRightX",
    turn: { rate: 0.14, max: 0.16 },
    bend: 22,
    wind: 17,
    wave: { base: 4, wind: 5.5, speed: 5.4, phase: 0.6 },
    tip: 26,
  },
} as const;

const openOf = (pose: Pose, side: Side) =>
  side === "left" ? pose.eyeLeftOpen : pose.eyeRightOpen;

const isOpen = (pose: Pose, side: Side) => openOf(pose, side) > 0.001;

export class Face {
  readonly #textures: Record<string, Texture>;
  readonly #lipCols: ReturnType<typeof lipProfiles>;
  readonly #eyes = {
    left: new PaintBuffer(EYE_BUF, EYE_BUF),
    right: new PaintBuffer(EYE_BUF, EYE_BUF),
  };
  readonly #bangs;
  readonly #sideHair;

  constructor(
    textures: Record<string, Texture>,
    lipCols: ReturnType<typeof lipProfiles>,
  ) {
    this.#textures = textures;
    this.#lipCols = lipCols;
    this.#bangs = verticalBend(
      rectOf(textures.hair_front_center),
      116,
      284,
      40,
    );
    this.#sideHair = {
      left: verticalBend(rectOf(textures.hair_side_left), 138, 322, 36),
      right: verticalBend(rectOf(textures.hair_side_right), 174, 428, 40),
    };
  }

  resize(resolution: number) {
    for (const side of SIDES) this.#eyes[side].resize(resolution);
  }

  destroy() {
    for (const side of SIDES) this.#eyes[side].destroy();
  }

  /** 顔を描き、painter より先に target へ描いておくバッファを返す */
  draw(painter: Painter, stance: Stance) {
    const openEyes = SIDES.filter((side) => isOpen(stance.pose, side));
    for (const side of openEyes) this.#paintOpenEye(side, stance);

    around(painter, PIVOTS.head, stance.face, () =>
      painter.drawImage(this.#textures.face_base),
    );
    this.#drawCheeks(painter, stance);
    for (const side of SIDES) this.#drawEye(painter, side, stance);
    const { noseX, noseY } = stance.parallax;
    painter.drawImage(this.#textures.nose, noseX, noseY);
    this.#drawMouth(painter, stance);
    this.#drawBangs(painter, stance);
    this.#drawBrows(painter, stance);
    for (const side of SIDES) this.#drawSideHair(painter, side, stance);
    drawMoodMarks(painter, stance.pose, stance.hx, stance.parallax);

    return openEyes.map((side) => this.#eyes[side]);
  }

  #drawCheeks(painter: Painter, { pose, parallax }: Stance) {
    const opacity = clamp(pose.cheek, 0, 1);
    if (opacity <= 0.01) return;
    const scale = 0.88 + opacity * 0.24;
    const placement = {
      x: parallax.cheekX,
      y: parallax.cheekY,
      scaleX: scale,
      scaleY: scale,
    };
    painter.save();
    painter.globalAlpha = Math.min(1, opacity * 1.15);
    around(painter, PIVOTS.cheekLeft, placement, () =>
      painter.drawImage(this.#textures.cheek_left),
    );
    around(painter, PIVOTS.cheekRight, placement, () =>
      painter.drawImage(this.#textures.cheek_right),
    );
    painter.restore();
  }

  // 黒目を白目の形で切り抜き、まぶたより上を消す。つぶすときは目ごとつぶすので、別のバッファに描く
  #paintOpenEye(side: Side, { pose, hx, hy }: Stance) {
    const { pivot } = EYES[side];
    const eye = this.#eyes[side].painter;
    const sclera = this.#textures[`eye_${side}_sclera`];
    const { irisScale, wetEyes } = pose.extra;
    eye.begin();
    eye.translate(EYE_BUF / 2, EYE_BUF / 2);
    eye.drawImage(sclera, -pivot.x, -pivot.y);
    eye.save();
    eye.clipToImage(sclera, -pivot.x, -pivot.y);
    eye.save();
    eye.translate(pose.gazeX * 10 + hx * 3.5, -pose.gazeY * 8.5 - hy * 2.5);
    eye.scale(irisScale, irisScale);
    eye.drawImage(this.#textures[`eye_${side}_iris`], -pivot.x, -pivot.y);
    eye.restore();
    wetEye(eye, side, wetEyes, pose.time);
    eye.restore();
    cutAboveLid(eye, side, pose.extra);
    eye.end();
  }

  #drawEye(painter: Painter, side: Side, stance: Stance) {
    const { pose, hx, parallax } = stance;
    const { sign, pivot } = EYES[side];
    const open = openOf(pose, side);
    const nearer = sign * hx;
    painter.save();
    painter.translate(
      pivot.x + parallax.eyeX - nearer * 1.5,
      pivot.y + parallax.eyeY,
    );
    painter.scale(
      1 - Math.max(0, -nearer) * 0.14 + Math.max(0, nearer) * 0.03,
      1,
    );
    if (isOpen(pose, side)) this.#drawOpenEye(painter, side, pose);
    drawLoweredLid(
      painter,
      side,
      this.#textures[`eye_${side}_closed`],
      pivot,
      pose.extra,
      open,
    );
    this.#drawClosedEye(painter, side, pose);
    painter.restore();
  }

  #drawOpenEye(painter: Painter, side: Side, pose: Pose) {
    const { sign, pivot } = EYES[side];
    const open = openOf(pose, side);
    const closing = 1 - Math.min(1, open);
    painter.save();
    painter.globalAlpha *= Math.min(1, open / 0.1);

    painter.save();
    painter.translate(0, closing * 10);
    painter.scale(1, clamp(open, 0.06, 1.16));
    painter.drawImage(this.#eyes[side].image, -EYE_BUF / 2, -EYE_BUF / 2);
    painter.restore();

    painter.translate(0, closing * 20 - Math.max(0, open - 1) * 8);
    painter.rotate(sign * 0.09 * clamp((-pose.brow - 0.2) / 0.8, 0, 1));
    painter.scale(1, Math.max(0.32, 1 - closing * 0.62));
    painter.globalAlpha *= lashAlpha(pose.extra);
    placeLid(painter, side, pose.extra);
    painter.drawImage(this.#textures[`eye_${side}_lash`], -pivot.x, -pivot.y);
    painter.restore();
  }

  #drawClosedEye(painter: Painter, side: Side, pose: Pose) {
    const { pivot } = EYES[side];
    const open = openOf(pose, side);
    const alpha = 1 - open / 0.28;
    if (alpha <= 0.01) return;
    const smiling = pose.extra.smileEye > 0.35 && open < 0.25;
    const [shape, dy] = smiling ? ["happy", 18] : ["closed", 0];
    painter.save();
    painter.globalAlpha *= alpha;
    painter.drawImage(
      this.#textures[`eye_${side}_${shape}`],
      -pivot.x,
      dy - pivot.y,
    );
    painter.restore();
  }

  #drawMouth(painter: Painter, stance: Stance) {
    const { pose, hx, parallax } = stance;
    const { extra, lipSync } = pose;
    const openness = Math.max(pose.mouthOpen, lipSync.open);
    // とがらせた口と閉じた口は形が違う。重ねて切り替えると、口が 2 つに見える
    if (extra.poutMouth >= 0.5 && openness < 0.1) {
      this.#aroundMouth(painter, stance, 0.06, () =>
        painter.drawImage(this.#textures.mouth_pout),
      );
      return;
    }
    const spoken = Object.values(lipSync.weights).some(Boolean);
    const shape = mouthShape(
      openness,
      spoken ? lipSync.weights : { [extra.defaultVowel ?? "a"]: 1 },
    );
    const open = openness > 0.02;
    if (extra.mouthFrown > 0.01) {
      const lips = frownLips(this.#lipCols, shape, extra, pose.time);
      const inside = this.#textures.mouth3_inside;
      drawFrownMouth(painter, inside, lips, hx, parallax, open);
      return;
    }
    this.#aroundMouth(painter, stance, 0.08, () => {
      if (open) this.#drawOpenMouth(painter, shape);
      around(painter, MOUTH_ANCHOR, { scaleX: shape.width }, () =>
        painter.drawImage(this.#textures.mouth3_upper),
      );
    });
  }

  #aroundMouth(
    painter: Painter,
    { hx, parallax }: Stance,
    narrowing: number,
    draw: () => void,
  ) {
    const placement = {
      x: parallax.mouthX,
      y: parallax.mouthY,
      scaleX: 1 - Math.abs(hx) * narrowing,
    };
    around(painter, PIVOTS.mouth, placement, draw);
  }

  #drawOpenMouth(painter: Painter, { drop, width, fang }: MouthShape) {
    const t = this.#textures;
    const stretch = { scaleX: width, scaleY: drop };
    painter.save();
    this.#clipBetweenLips(painter, drop, width);
    around(painter, MOUTH_ANCHOR, stretch, () =>
      painter.drawImage(t.mouth3_inside),
    );
    if (fang > 0.01) {
      painter.globalAlpha = fang;
      painter.drawImage(t.mouth3_fang, (FANG_X - MOUTH_ANCHOR.x) * (width - 1));
    }
    painter.restore();

    // 下唇をつぶすと線が細る。1px ずつずらして重ね、上唇と同じ太さに保つ
    const extra = Math.min(2, Math.round(LIP_LINE * (1 - drop) * 0.6));
    for (let k = 0; k <= extra; k++)
      around(painter, MOUTH_ANCHOR, { y: -k, ...stretch }, () =>
        painter.drawImage(t.mouth3_lower),
      );
  }

  // 口の中と牙は、上唇の線と、下ろした下唇の線のあいだにだけ見える
  #clipBetweenLips(painter: Painter, drop: number, width: number) {
    const { x: ax, y: ay } = MOUTH_ANCHOR;
    const sx = (x: number) => ax + (x - ax) * width;
    const sy = (y: number) => ay + (y - ay) * drop;
    painter.beginPath();
    for (const [x, upper] of this.#lipCols) painter.lineTo(sx(x), upper);
    for (const [x, , lower] of this.#lipCols.toReversed())
      painter.lineTo(sx(x), sy(lower));
    painter.closePath();
    painter.clip();
  }

  #drawBangs(painter: Painter, { pose, swing, parallax }: Stance) {
    const { hairFrontX: x, hairFrontY: y } = parallax;
    const crown = {
      x: x * 0.85,
      y: y * 0.9 - 18,
      rotate: Math.tanh(swing.hairFront * 0.03) * 0.04,
    };
    around(painter, PIVOTS.hairFront, crown, () =>
      painter.drawImage(this.#textures.hair_crown_fill),
    );
    this.#bangs.update({
      bendX: swing.hairFront * 17 + pose.wind * 14,
      waveAmp: 3.5 + Math.abs(pose.wind) * 4.5,
      wavePhase: pose.time * 5.6,
      tipBend: swing.hairFrontTip * 20,
    });
    const bangs = { x, y, rotate: Math.tanh(swing.hairFront * 0.08) * 0.09 };
    around(painter, PIVOTS.hairFront, bangs, () =>
      painter.drawMesh(this.#textures.hair_front_center, this.#bangs),
    );
  }

  #drawBrows(painter: Painter, { pose, parallax }: Stance) {
    const { browVisible, browTilt } = pose.extra;
    if (browVisible <= 0.02) return;
    const x = parallax.browX;
    const y = parallax.browY - pose.brow * 12;
    const turn = pose.brow * 0.28 + browTilt;
    painter.save();
    painter.globalAlpha = browVisible;
    around(painter, PIVOTS.browLeft, { x, y, rotate: -turn }, () =>
      painter.drawImage(this.#textures.eyebrow_left),
    );
    around(painter, PIVOTS.browRight, { x, y, rotate: turn }, () =>
      painter.drawImage(this.#textures.eyebrow_right),
    );
    painter.restore();
  }

  #drawSideHair(
    painter: Painter,
    side: Side,
    { pose, swing, parallax }: Stance,
  ) {
    const { pivot, turn, bend, wind, wave, tip, spring, shift } =
      SIDE_HAIR[side];
    const swung = swing[spring];
    const mesh = this.#sideHair[side];
    mesh.update({
      bendX: swung * bend + pose.wind * wind,
      waveAmp: wave.base + Math.abs(pose.wind) * wave.wind,
      wavePhase: pose.time * wave.speed + wave.phase,
      tipBend: swing[`${spring}Tip`] * tip,
    });
    const placement = {
      x: parallax[shift],
      y: parallax.hairSideY,
      rotate: Math.tanh(swung * turn.rate) * turn.max,
    };
    around(painter, pivot, placement, () =>
      painter.drawMesh(this.#textures[`hair_side_${side}`], mesh),
    );
  }
}
