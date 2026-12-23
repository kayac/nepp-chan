import {
  FillGradient,
  ImageSource,
  Rectangle,
  RenderTexture,
  TextStyle,
  Texture,
} from "pixi.js";
import { type Camera, frameOf, type Point, type Size } from "../camera";
import type { Parts } from "../character";
import type { BlendedPhysics } from "../motionBlend";
import {
  cutAboveLid,
  drawLoweredLid,
  lashAlpha,
  placeLid,
  wetEye,
} from "../rig/eye-mood";
import { drawFrownMouth, frownLips } from "../rig/frown-mouth";
import { FORM_BOX, headFormAt } from "../rig/head-form";
import { drawMoodMarks } from "../rig/mood-marks";
import {
  LIP_LINE,
  lipProfiles,
  MOUTH_ANCHOR,
  mouthShape,
} from "../rig/mouth-rig";
import {
  chinDrop,
  drawJawLine,
  drawNeckStrip,
  drawScarfShade,
  scarfFollow,
  splitNeckArt,
} from "../rig/neck-seam";
import { ARM_B_SHOW_AT, armBAngles } from "../rig/physics";
import { ARM_B_JOINTS, MODEL_SIZE, PIVOTS } from "../rig/rig-config";
import {
  headWarpMesh,
  type Move,
  neckMesh,
  type Rect,
  tailBend,
  verticalBend,
} from "./meshes";
import { Painter } from "./painter";

export type Pose = ReturnType<BlendedPhysics["step"]>;
type HairTips = Record<
  `${"hairFront" | "hairSideL" | "hairSideR" | "hairBack"}Tip`,
  number
>;
type Side = "left" | "right";
type HeadParallax = ReturnType<typeof headParallaxFor>;

interface Buffer {
  painter: Painter;
  target: RenderTexture;
  image: Texture;
}

interface ArmSwitch {
  alphaA: number;
  alphaB: number;
}

const HEAD_WARP = {
  rx: FORM_BOX.w / 2,
  ry: FORM_BOX.h / 2,
  cx: FORM_BOX.x + FORM_BOX.w / 2,
  cy: FORM_BOX.y + FORM_BOX.h / 2,
  ampX: 40,
  ampY: 22,
  cols: 12,
  rows: 11,
  parallaxKeep: 0.5,
};
// 頭と目の部品を描き込む範囲。髪がいちばん大きく揺れても、頭がいちばん傾いても収まる
const HEAD_BUF = { x: 160, y: 60, w: 480, h: 430 };
const EYE_BUF = 80;
// 右を向くとき、右の横髪は下の顔と一緒に動かす。動かさないと右目にかぶる
const RIGHT_HAIR_FOLLOW = 8;
// followX < 1: 首の毛羽立った両脇が、顎の横の動きを全部受けるとマフラーの外へはみ出す
const NECK_CHIN = { x: 406, y: 436, bottom: 476, followX: 0.3 };
// 描かれた顔は少し左を向いているので、右は Head X +20 で向き切る。その先は割合を落として回し続ける
const X_KNEE = 20 / 30;
const X_FRONT = { rate: 0.25, eye: 0.25 };
const MAX_BUFFER_RESOLUTION = 3;
const TAU = Math.PI * 2;
const stay: Move = (x, y) => [x, y];

const turnX = (headX: number, part: keyof typeof X_FRONT = "rate") => {
  const hx = headX / 30;
  return hx > X_KNEE ? X_KNEE + (hx - X_KNEE) * X_FRONT[part] : hx;
};

function headParallaxFor(hx: number, hy: number, keep: number) {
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
    hairSideRightX: hx * 13.5 * keep + RIGHT_HAIR_FOLLOW * Math.max(0, hx),
    hairSideY: -hy * 7.5 * keep,
    // ベレー帽は曲げずに上から描くので、曲げた頭頂に乗るよう、ずれを減らさない
    beretX: hx * 11.5,
    beretY: -hy * 8.5,
  };
}

const faceScale = (hx: number, hy: number) => ({
  x: 1 - Math.abs(hx) * 0.04,
  y: 1 - Math.abs(hy) * 0.025,
});

const headWarpMove = (hx: number, hy: number): Move => {
  const { cx, cy, rx, ry, ampX, ampY } = HEAD_WARP;
  const form = headFormAt(hx, hy);
  return (x, y) => {
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    const d = Math.max(0, 1 - u * u - v * v);
    const [fx, fy] = form(x, y);
    return [x + ampX * hx * d * d + fx, y - ampY * hy * d * d + fy];
  };
};

const textureOf = ({
  image,
  at,
}: {
  image: HTMLImageElement | HTMLCanvasElement;
  at: Point;
}) =>
  new Texture({
    source: new ImageSource({ resource: image }),
    orig: new Rectangle(0, 0, MODEL_SIZE, MODEL_SIZE),
    trim: new Rectangle(at.x, at.y, image.width, image.height),
  });

const rectOf = ({ trim }: Texture): Rect => ({
  x: trim.x,
  y: trim.y,
  w: trim.width,
  h: trim.height,
});

const createBuffer = (width: number, height: number): Buffer => {
  const target = RenderTexture.create({ width, height, antialias: true });
  return {
    painter: new Painter(),
    target,
    // target の大きさは画素の整数倍に丸まる。そのまま貼ると絵が伸び縮みするので、決めた範囲だけを貼る
    image: new Texture({
      source: target.source,
      frame: new Rectangle(0, 0, width, height),
    }),
  };
};

export class RigScene {
  readonly #textures: Record<string, Texture>;
  readonly #lipCols: ReturnType<typeof lipProfiles>;
  readonly #main = new Painter();
  readonly #head = createBuffer(HEAD_BUF.w, HEAD_BUF.h);
  readonly #eyes = {
    left: createBuffer(EYE_BUF, EYE_BUF),
    right: createBuffer(EYE_BUF, EYE_BUF),
  };
  readonly #queued: Buffer[] = [];
  readonly #meshes;
  readonly #shadow = new FillGradient({
    type: "radial",
    center: { x: 0, y: 0 },
    innerRadius: 10,
    outerCenter: { x: 0, y: 0 },
    outerRadius: 195,
    colorStops: [
      { offset: 0, color: "rgba(0, 0, 0, 0.28)" },
      { offset: 1, color: "rgba(0, 0, 0, 0)" },
    ],
    textureSpace: "global",
  });
  readonly #zzz = new TextStyle({
    fontFamily: ["Hiragino Sans", "sans-serif"],
    fontWeight: "700",
    fontSize: 32,
    fill: "#E8F6FA",
    stroke: { color: "#4A3832", width: 5 },
  });
  #resolution = 0;

  constructor(parts: Parts) {
    this.#lipCols = lipProfiles(parts.mouth3_upper, parts.mouth3_lower);
    this.#textures = Object.fromEntries(
      Object.entries({
        ...parts,
        ...splitNeckArt({
          face_base: parts.face_base,
          scarf_collar: parts.scarf_collar,
          neck: parts.neck,
        }),
      }).map(([id, part]) => [id, textureOf(part)]),
    );
    const rect = (id: string) => rectOf(this.#textures[id]);
    this.#meshes = {
      tail: tailBend(rect("tail"), 545, 808, 44),
      hairBack: verticalBend(rect("hair_back"), 215, 398, 36),
      bangs: verticalBend(rect("hair_front_center"), 116, 284, 40),
      sideLeft: verticalBend(rect("hair_side_left"), 138, 322, 36),
      sideRight: verticalBend(rect("hair_side_right"), 174, 428, 40),
      scarfTail: verticalBend(rect("scarf_tail"), 486, 652, 36),
      neck: neckMesh(rect("neck"), NECK_CHIN.y, NECK_CHIN.bottom),
      head: headWarpMesh(HEAD_BUF, FORM_BOX, HEAD_WARP.cols, HEAD_WARP.rows),
    };
  }

  get root() {
    return this.#main.root;
  }

  // root より先に、この順で target へ描く。頭の中に目を描くので、目が先に並ぶ
  get buffers(): readonly Buffer[] {
    return this.#queued;
  }

  destroy() {
    for (const texture of Object.values(this.#textures)) texture.destroy(true);
    for (const { target, image } of [
      this.#head,
      this.#eyes.left,
      this.#eyes.right,
    ]) {
      image.destroy();
      target.destroy(true);
    }
    this.#shadow.destroy();
  }

  draw(pose: Pose, camera: Camera, size: Size, dpr: number) {
    const painter = this.#main;
    const t = this.#textures;
    const { scale, x, y } = frameOf(size, camera);
    this.#setResolution(Math.min(MAX_BUFFER_RESOLUTION, scale * dpr));
    this.#queued.length = 0;
    painter.begin();
    painter.transform(scale, 0, 0, scale, x, y);

    const p = pose.physics as Pose["physics"] & HairTips;
    const hx = turnX(pose.headX);
    const hy = pose.headY / 30;
    const hzRad = (pose.headZ * Math.PI) / 180;
    const bodyLeanAngle = pose.bodyX * 0.085;
    const bodyShiftX = pose.bodyX * 26;
    const bodyTwistScaleX = 1 - Math.abs(pose.bodyZ) * 0.065;
    const bodyTwistShear = pose.bodyZ * 0.055;
    const breathLift = -pose.breathAmt * 6.5;
    const squashX = 1 - pose.squash * 0.65 + pose.breathAmt * 0.012;
    const squashY = 1 + pose.squash + pose.breathAmt * 0.014;

    painter.save();
    const shadowScale = Math.max(0.55, 1 + pose.hopY / 220);
    painter.translate(PIVOTS.feet.x + bodyShiftX * 0.35, 1002);
    painter.scale(shadowScale, 1);
    painter.fillStyle = this.#shadow;
    painter.beginPath();
    painter.ellipse(0, 0, 195, 32, 0, 0, TAU);
    painter.fill();
    painter.restore();

    painter.translate(PIVOTS.feet.x + bodyShiftX, PIVOTS.feet.y + pose.hopY);
    painter.rotate(bodyLeanAngle);
    painter.scale(squashX, squashY);
    painter.translate(-PIVOTS.feet.x, -PIVOTS.feet.y);

    painter.save();
    painter.translate(PIVOTS.tail.x + pose.bodyZ * -10, PIVOTS.tail.y);
    painter.rotate(Math.tanh(p.tail * 0.2) * 0.22 - pose.bodyZ * 0.09);
    painter.translate(-PIVOTS.tail.x, -PIVOTS.tail.y);
    this.#meshes.tail.update({
      bendY: -p.tail * 22,
      bendX: p.tail * 18 + pose.wind * 16,
      waveAmp: 7 + Math.abs(pose.wind) * 7,
      wavePhase: pose.time * 4.2,
    });
    painter.drawMesh(t.tail, this.#meshes.tail);
    painter.restore();

    const warpOn = Math.abs(hx) > 0.004 || Math.abs(hy) > 0.004;
    const move = warpOn ? headWarpMove(hx, hy) : stay;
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
    );
    const toBody = this.#faceToBody(hx, hy, headParallax, move, headAt);
    const drop = chinDrop(toBody, neckLift);
    const follow = scarfFollow(drop, hzRad);

    const applyHeadTransform = () => {
      painter.translate(headAt.x, headAt.y);
      painter.rotate(headAt.angle);
      painter.translate(-PIVOTS.neck.x, -PIVOTS.neck.y);
    };
    const applyBodyTwist = () => {
      painter.translate(PIVOTS.waist.x, PIVOTS.waist.y);
      painter.transform(bodyTwistScaleX, 0, bodyTwistShear, 1, 0, 0);
      painter.translate(-PIVOTS.waist.x, -PIVOTS.waist.y);
    };

    painter.save();
    applyHeadTransform();
    painter.save();
    painter.translate(-hx * 5, -hy * 2);
    painter.drawImage(t.hair_back_base);
    painter.restore();

    painter.save();
    painter.translate(-hx * 3.5, hy * 2.5);
    painter.translate(PIVOTS.hairBack.x, PIVOTS.hairBack.y);
    painter.rotate(Math.tanh(p.hairBack * 0.12) * 0.14);
    painter.translate(-PIVOTS.hairBack.x, -PIVOTS.hairBack.y);
    this.#meshes.hairBack.update({
      bendX: p.hairBack * 16 + pose.wind * 12,
      waveAmp: 3.5 + Math.abs(pose.wind) * 4.5,
      wavePhase: pose.time * 5.0,
      tipBend: p.hairBackTip * 20,
    });
    painter.drawMesh(t.hair_back, this.#meshes.hairBack);
    painter.restore();

    painter.save();
    painter.translate(hx * 1.5, -hy * 1.5);
    painter.translate(PIVOTS.earLeft.x, PIVOTS.earLeft.y + earDroop * 30);
    painter.rotate(Math.tanh(p.ear * 0.2) * 0.2 - hy * 0.05 - earDroop);
    painter.translate(-PIVOTS.earLeft.x, -PIVOTS.earLeft.y);
    painter.drawImage(t.ear_left);
    painter.restore();

    painter.save();
    painter.translate(hx * 1.5, -hy * 1.5);
    painter.translate(PIVOTS.earRight.x, PIVOTS.earRight.y + earDroop * 30);
    painter.rotate(-Math.tanh(p.ear * 0.2) * 0.2 + hy * 0.05 + earDroop);
    painter.translate(-PIVOTS.earRight.x, -PIVOTS.earRight.y);
    painter.drawImage(t.ear_right);
    painter.restore();
    painter.restore();

    const swL: ArmSwitch = pose.armSwitchL ?? { alphaA: 1, alphaB: 0 };
    const swR: ArmSwitch = pose.armSwitchR ?? { alphaA: 1, alphaB: 0 };
    // 右肩は手前にあるので、右腕だけを上げたときは体の前に描く。両腕を上げたときは、どちらも体の後ろ
    const rightFront = swR.alphaB > 0.01 && swL.alphaB <= 0.01;
    const drawRightArmB = () =>
      this.#drawArmB(
        painter,
        "right",
        pose.armRaiseR,
        swR,
        pose,
        Math.tanh(p.armR * 0.14) * 0.14 - pose.breathAmt * 0.03,
        breathLift,
      );

    if (swL.alphaB > 0.01 || (swR.alphaB > 0.01 && !rightFront)) {
      painter.save();
      applyBodyTwist();
      if (swL.alphaB > 0.01)
        this.#drawArmB(
          painter,
          "left",
          pose.armRaiseL,
          swL,
          pose,
          Math.tanh(p.armL * 0.14) * 0.14 + pose.breathAmt * 0.03,
          breathLift,
        );
      if (swR.alphaB > 0.01 && !rightFront) drawRightArmB();
      painter.restore();
    }

    painter.save();
    applyBodyTwist();
    painter.drawImage(t.body_legs);
    painter.restore();

    painter.save();
    applyBodyTwist();
    this.#drawNeckToChin(
      painter,
      neckX - PIVOTS.neck.x,
      neckY - PIVOTS.neck.y,
      hx,
      hy,
      move,
    );

    const liftL = Math.max(-0.15, Math.min(ARM_B_SHOW_AT, pose.armRaiseL));
    const liftR = Math.max(-0.15, Math.min(ARM_B_SHOW_AT, pose.armRaiseR));
    if (swL.alphaA > 0.01) {
      painter.save();
      painter.globalAlpha *= swL.alphaA;
      const centre = this.#shoulderCentre("left", liftL, pose, breathLift);
      painter.translate(centre.x, centre.y);
      painter.rotate(
        liftL * 0.44 + Math.tanh(p.armL * 0.12) * 0.12 + pose.breathAmt * 0.03,
      );
      painter.translate(-PIVOTS.armLeft.x, -PIVOTS.armLeft.y);
      painter.drawImage(t.arm_left_seamless);
      painter.restore();
    }

    // 左腕と同じくマフラーの垂れの後ろ。前に描くと、手の先が垂れの端を隠す
    if (swR.alphaA > 0.01) {
      painter.save();
      painter.globalAlpha *= swR.alphaA;
      const centre = this.#shoulderCentre("right", liftR, pose, breathLift);
      painter.translate(centre.x, centre.y);
      painter.rotate(
        -liftR * 0.44 + Math.tanh(p.armR * 0.12) * 0.12 - pose.breathAmt * 0.03,
      );
      painter.translate(-PIVOTS.armRight.x, -PIVOTS.armRight.y);
      painter.drawImage(t.arm_right_full);
      painter.restore();
    }
    if (rightFront) drawRightArmB();

    painter.save();
    painter.translate(
      PIVOTS.scarfTail.x + pose.bodyZ * 10,
      PIVOTS.scarfTail.y + breathLift + follow.tailY,
    );
    painter.rotate(Math.tanh(p.scarfTail * 0.24) * 0.28 + pose.bodyZ * 0.08);
    painter.translate(-PIVOTS.scarfTail.x, -PIVOTS.scarfTail.y);
    this.#meshes.scarfTail.update({
      bendX: p.scarfTail * 22 + pose.wind * 18,
      waveAmp: 4 + Math.abs(pose.wind) * 6,
      wavePhase: pose.time * 5.8,
      tipBend: 0,
    });
    painter.drawMesh(t.scarf_tail, this.#meshes.scarfTail);
    painter.restore();
    painter.restore();

    const drawCollar = (texture: Texture) => {
      painter.save();
      applyBodyTwist();
      painter.translate(
        PIVOTS.scarfCollar.x + hx * 5 + pose.bodyZ * 8,
        PIVOTS.scarfCollar.y + breathLift - hy * 2 + follow.y,
      );
      painter.rotate(hzRad * 0.25 + follow.rotate);
      painter.scale(1 + pose.breathAmt * 0.015, 1 + pose.breathAmt * 0.01);
      painter.translate(-PIVOTS.scarfCollar.x, -PIVOTS.scarfCollar.y);
      painter.drawImage(texture);
      painter.restore();
    };

    drawNeckStrip(painter, t.neck_strip, toBody);
    drawCollar(t.scarf_collar);
    drawScarfShade(painter, toBody, drop, () => drawCollar(t.scarf_shade));

    painter.save();
    applyHeadTransform();
    if (warpOn) {
      const head = this.#head.painter;
      head.begin();
      head.translate(-HEAD_BUF.x, -HEAD_BUF.y);
      this.#drawHeadFeatures(head, pose, headParallax);
      head.end();
      this.#queued.push(this.#head);
      this.#meshes.head.update(move);
      painter.drawMesh(this.#head.image, this.#meshes.head);
    } else {
      this.#drawHeadFeatures(painter, pose, headParallax);
    }

    painter.save();
    const bBounce = Math.max(-0.1, Math.min(0.1, p.beretBounce * 0.07));
    painter.translate(
      PIVOTS.beret.x + headParallax.beretX + Math.tanh(p.beret * 0.4) * 6,
      PIVOTS.beret.y + headParallax.beretY + Math.tanh(p.beretBounce * 0.5) * 7,
    );
    painter.rotate(Math.tanh(p.beret * 0.08) * 0.08 + pose.wind * 0.025);
    painter.scale(1 - bBounce * 0.5, 1 + bBounce);
    painter.translate(-PIVOTS.beret.x, -PIVOTS.beret.y);
    painter.drawImage(t.beret);
    painter.restore();

    this.#drawSleepZzz(painter, pose.extra.sleepZzz, pose.time);
    painter.restore();
    drawJawLine(painter, toBody, () => drawCollar(t.scarf_line));
    painter.end();
  }

  // バッファの 1 単位あたりの画素を画面に合わせる。合わせないと、頭や目だけ体より粗く見える
  #setResolution(resolution: number) {
    if (resolution === this.#resolution) return;
    this.#resolution = resolution;
    this.#head.target.resize(HEAD_BUF.w, HEAD_BUF.h, resolution);
    for (const { target } of [this.#eyes.left, this.#eyes.right])
      target.resize(EYE_BUF, EYE_BUF, resolution);
  }

  // 下ろした腕と関節のある腕は、同じ点を中心に回す。入れ替わるときに肩が動かない
  #shoulderCentre(side: Side, lift: number, pose: Pose, breathLift: number) {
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

  #drawArmB(
    painter: Painter,
    side: Side,
    lift: number,
    sw: ArmSwitch,
    pose: Pose,
    sway: number,
    breathLift: number,
  ) {
    const t = this.#textures;
    const j = ARM_B_JOINTS[side];
    const sign = side === "left" ? 1 : -1;
    const base = armBAngles(lift);
    const wave = (side === "left" ? pose.armWaveL : pose.armWaveR) || 0;
    const elbow =
      base.elbow + ((side === "left" ? pose.elbowL : pose.elbowR) || 0);
    const wrist =
      base.wrist + ((side === "left" ? pose.wristL : pose.wristR) || 0);
    painter.save();
    painter.globalAlpha *= sw.alphaB;
    const centre = this.#shoulderCentre(
      side,
      Math.max(-0.15, Math.min(ARM_B_SHOW_AT, lift)),
      pose,
      breathLift,
    );
    painter.translate(centre.x, centre.y);
    painter.rotate(sign * base.shoulder + wave + sway);
    painter.translate(-j.shoulder.x, -j.shoulder.y);
    // 前腕は上腕の上。逆だと、曲げたひじを上腕の輪郭の線が横切る
    painter.drawImage(t[`armB_${side}_upper`]);
    painter.translate(j.elbow.x, j.elbow.y);
    painter.rotate(sign * Math.max(-0.4, Math.min(2.1, elbow)));
    painter.translate(-j.elbow.x, -j.elbow.y);
    painter.drawImage(t[`armB_${side}_fore`]);
    painter.translate(j.wrist.x, j.wrist.y);
    painter.rotate(sign * Math.max(-0.52, Math.min(0.52, wrist)));
    painter.translate(-j.wrist.x, -j.wrist.y);
    painter.drawImage(t[`armB_${side}_hand`]);
    painter.restore();
  }

  // 顎の線より上の首は顎と動き、下はマフラーの下の位置まで傾いて伸びる。そうしないと、ほとんど動かない首から顎が浮いて外れる
  #drawNeckToChin(
    painter: Painter,
    ox: number,
    oy: number,
    hx: number,
    hy: number,
    move: Move,
  ) {
    const { x: cx, y: top, followX } = NECK_CHIN;
    const [mx, my] = move(cx, top);
    const tx = hx * 6 + mx - cx;
    const ty = -hy * 4.5 + my - top;
    const body = { x: hx * 4, y: -hy * 3 };
    const chin = { x: body.x + (tx - body.x) * followX, y: ty };
    painter.save();
    painter.translate(ox, oy);
    this.#meshes.neck.update(chin, body);
    painter.drawMesh(this.#textures.neck, this.#meshes.neck);
    painter.restore();
  }

  #drawEye(painter: Painter, side: Side, pose: Pose, parallax: HeadParallax) {
    const t = this.#textures;
    const isLeft = side === "left";
    const pivot = isLeft ? PIVOTS.eyeLeft : PIVOTS.eyeRight;
    const open = isLeft ? pose.eyeLeftOpen : pose.eyeRightOpen;
    const hx = turnX(pose.headX);
    const hy = pose.headY / 30;
    const hxEye = turnX(pose.headX, "eye");
    const perspScaleX = isLeft
      ? 1 - Math.max(0, -hxEye) * 0.14 + Math.max(0, hxEye) * 0.03
      : 1 - Math.max(0, hxEye) * 0.14 + Math.max(0, -hxEye) * 0.03;
    const closedAlpha = open < 0.28 ? 1 - open / 0.28 : 0;
    const openAlpha = open < 0.1 ? open / 0.1 : 1;

    painter.save();
    painter.translate(
      pivot.x + parallax.eyeX + (isLeft ? -hx * 1.5 : hx * 1.5),
      pivot.y + parallax.eyeY,
    );
    painter.scale(perspScaleX, 1);

    if (openAlpha > 0.01) {
      const eye = this.#eyes[side];
      this.#paintOpenEye(eye.painter, side, pose, pivot, hx, hy);
      this.#queued.push(eye);
      painter.save();
      painter.globalAlpha *= openAlpha;
      painter.translate(0, (1 - Math.min(1, open)) * 10);
      painter.scale(1, Math.max(0.06, Math.min(1.16, open)));
      painter.drawImage(eye.image, -EYE_BUF / 2, -EYE_BUF / 2);
      painter.restore();

      painter.save();
      painter.globalAlpha *= openAlpha;
      const closeT = 1 - Math.min(1, open);
      const tilt =
        pose.brow < -0.2
          ? (isLeft ? 0.09 : -0.09) * Math.min(1, (-pose.brow - 0.2) / 0.8)
          : 0;
      painter.translate(0, closeT * 20 - Math.max(0, open - 1) * 8);
      painter.rotate(tilt);
      painter.scale(1, Math.max(0.32, 1 - closeT * 0.62));
      painter.globalAlpha *= lashAlpha(pose.extra);
      placeLid(painter, side, pose.extra);
      painter.drawImage(t[`eye_${side}_lash`], -pivot.x, -pivot.y);
      painter.restore();
    }

    drawLoweredLid(
      painter,
      side,
      t[`eye_${side}_closed`],
      pivot,
      pose.extra,
      open,
    );

    if (closedAlpha > 0.01) {
      const smileWink = pose.extra.smileEye > 0.35 && open < 0.25;
      painter.save();
      painter.globalAlpha *= closedAlpha;
      if (smileWink) {
        painter.translate(0, 18);
        painter.drawImage(t[`eye_${side}_happy`], -pivot.x, -pivot.y);
      } else {
        painter.drawImage(t[`eye_${side}_closed`], -pivot.x, -pivot.y);
      }
      painter.restore();
    }
    painter.restore();
  }

  // 黒目を白目の形で切り抜き、まぶたより上を消す。つぶすときは目ごとつぶすので、別のバッファに描く
  #paintOpenEye(
    eye: Painter,
    side: Side,
    pose: Pose,
    pivot: Point,
    hx: number,
    hy: number,
  ) {
    const t = this.#textures;
    const sclera = t[`eye_${side}_sclera`];
    eye.begin();
    eye.translate(EYE_BUF / 2, EYE_BUF / 2);
    eye.drawImage(sclera, -pivot.x, -pivot.y);
    eye.save();
    eye.clipToImage(sclera, -pivot.x, -pivot.y);
    eye.save();
    eye.translate(pose.gazeX * 10 + hx * 3.5, -pose.gazeY * 8.5 - hy * 2.5);
    eye.scale(pose.extra.irisScale, pose.extra.irisScale);
    eye.drawImage(t[`eye_${side}_iris`], -pivot.x, -pivot.y);
    eye.restore();
    wetEye(eye, side, pose.extra.wetEyes, pose.time);
    eye.restore();
    cutAboveLid(eye, side, pose.extra);
    eye.end();
  }

  #drawSleepZzz(painter: Painter, alpha: number, time: number) {
    if (alpha <= 0.02) return;
    for (let i = 0; i < 3; i++) {
      const p = (time * 0.45 + i * 0.33) % 1;
      const size = 0.65 + p * 0.55;
      painter.save();
      painter.globalAlpha = Math.sin(p * Math.PI) * alpha;
      painter.translate(190 - p * 58 + Math.sin(p * 6 + i) * 10, 310 - p * 115);
      painter.scale(size, size);
      painter.drawCenteredText(
        i % 2 === 0 ? "Z" : "z",
        this.#zzz,
        this.#resolution * 1.2,
      );
      painter.restore();
    }
  }

  #drawMouthRig(
    painter: Painter,
    shape: ReturnType<typeof mouthShape>,
    hx: number,
    parallax: HeadParallax,
    open: boolean,
  ) {
    const t = this.#textures;
    const cols = this.#lipCols;
    const { x: ax, y: ay } = MOUTH_ANCHOR;
    const { drop, width, fang } = shape;
    const sx = (x: number) => ax + (x - ax) * width;
    const sy = (y: number) => ay + (y - ay) * drop;
    const stretch = () => {
      painter.translate(ax, ay);
      painter.scale(width, drop);
      painter.translate(-ax, -ay);
    };

    painter.save();
    painter.translate(
      PIVOTS.mouth.x + parallax.mouthX,
      PIVOTS.mouth.y + parallax.mouthY,
    );
    painter.scale(1 - Math.abs(hx) * 0.08, 1);
    painter.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);

    if (open && cols.length > 1) {
      // 口の中と牙は、上唇の線と、下ろした下唇の線のあいだにだけ見える
      painter.save();
      painter.beginPath();
      for (const [x, upperMid] of cols) painter.lineTo(sx(x), upperMid);
      for (let i = cols.length - 1; i >= 0; i--)
        painter.lineTo(sx(cols[i][0]), sy(cols[i][2]));
      painter.closePath();
      painter.clip();
      painter.save();
      stretch();
      painter.drawImage(t.mouth3_inside);
      painter.restore();
      if (fang > 0.01) {
        painter.globalAlpha = fang;
        painter.drawImage(t.mouth3_fang, (391.5 - ax) * (width - 1), 0);
      }
      painter.restore();

      // 下唇をつぶすと線が細る。1px ずつずらして重ね、上唇と同じ太さに保つ
      const extra = Math.min(2, Math.round(LIP_LINE * (1 - drop) * 0.6));
      for (let k = 0; k <= extra; k++) {
        painter.save();
        painter.translate(0, -k);
        stretch();
        painter.drawImage(t.mouth3_lower);
        painter.restore();
      }
    }

    painter.translate(ax, 0);
    painter.scale(width, 1);
    painter.translate(-ax, 0);
    painter.drawImage(t.mouth3_upper);
    painter.restore();
  }

  #drawHeadFeatures(painter: Painter, pose: Pose, parallax: HeadParallax) {
    const t = this.#textures;
    const hx = turnX(pose.headX);
    const hy = pose.headY / 30;
    const p = pose.physics as Pose["physics"] & HairTips;

    const faceTurn = faceScale(hx, hy);
    painter.save();
    painter.translate(
      PIVOTS.head.x + parallax.faceX,
      PIVOTS.head.y + parallax.faceY,
    );
    painter.scale(faceTurn.x, faceTurn.y);
    painter.translate(-PIVOTS.head.x, -PIVOTS.head.y);
    painter.drawImage(t.face_base);
    painter.restore();

    const cheekOpacity = Math.max(0, Math.min(1, pose.cheek));
    if (cheekOpacity > 0.01) {
      const cheekScale = 0.88 + cheekOpacity * 0.24;
      for (const [id, pivot] of [
        ["cheek_left", PIVOTS.cheekLeft],
        ["cheek_right", PIVOTS.cheekRight],
      ] as const) {
        painter.save();
        painter.globalAlpha = Math.min(1, cheekOpacity * 1.15);
        painter.translate(pivot.x + parallax.cheekX, pivot.y + parallax.cheekY);
        painter.scale(cheekScale, cheekScale);
        painter.translate(-pivot.x, -pivot.y);
        painter.drawImage(t[id]);
        painter.restore();
      }
    }

    this.#drawEye(painter, "left", pose, parallax);
    this.#drawEye(painter, "right", pose, parallax);

    painter.save();
    painter.translate(parallax.noseX, parallax.noseY);
    painter.drawImage(t.nose);
    painter.restore();

    const lip = pose.lipSync || {
      open: pose.mouthOpen,
      weights: { a: pose.mouthOpen > 0.04 ? 1 : 0, i: 0, u: 0, e: 0, o: 0 },
    };
    const openW = Math.max(pose.mouthOpen, lip.open || 0);
    // とがらせた口と閉じた口は形が違う。重ねて切り替えると、口が 2 つに見える
    const pout = pose.extra.poutMouth >= 0.5 && openW < 0.1;
    if (pout) {
      painter.save();
      painter.translate(
        PIVOTS.mouth.x + parallax.mouthX,
        PIVOTS.mouth.y + parallax.mouthY,
      );
      painter.scale(1 - Math.abs(hx) * 0.06, 1);
      painter.translate(-PIVOTS.mouth.x, -PIVOTS.mouth.y);
      painter.drawImage(t.mouth_pout);
      painter.restore();
    } else {
      const weights: Record<string, number> = { ...lip.weights };
      if (Object.values(weights).every((w) => !w))
        weights[pose.extra.defaultVowel || "a"] = 1;
      const shape = mouthShape(openW, weights);
      const frown = pose.extra.mouthFrown ?? 0;
      if (frown > 0.01) {
        const lips = frownLips(this.#lipCols, shape, pose.extra, pose.time);
        drawFrownMouth(
          painter,
          t.mouth3_inside,
          lips,
          hx,
          parallax,
          openW > 0.02,
        );
      } else this.#drawMouthRig(painter, shape, hx, parallax, openW > 0.02);
    }

    painter.save();
    painter.translate(
      PIVOTS.hairFront.x + parallax.hairFrontX * 0.85,
      PIVOTS.hairFront.y + parallax.hairFrontY * 0.9 - 18,
    );
    painter.rotate(Math.tanh(p.hairFront * 0.03) * 0.04);
    painter.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
    painter.drawImage(t.hair_crown_fill);
    painter.restore();

    painter.save();
    painter.translate(
      PIVOTS.hairFront.x + parallax.hairFrontX,
      PIVOTS.hairFront.y + parallax.hairFrontY,
    );
    painter.rotate(Math.tanh(p.hairFront * 0.08) * 0.09);
    painter.translate(-PIVOTS.hairFront.x, -PIVOTS.hairFront.y);
    this.#meshes.bangs.update({
      bendX: p.hairFront * 17 + pose.wind * 14,
      waveAmp: 3.5 + Math.abs(pose.wind) * 4.5,
      wavePhase: pose.time * 5.6,
      tipBend: p.hairFrontTip * 20,
    });
    painter.drawMesh(t.hair_front_center, this.#meshes.bangs);
    painter.restore();

    const browAlpha = pose.extra.browVisible;
    if (browAlpha > 0.02) {
      const browDy = -pose.brow * 12;
      const browTurn = pose.brow * 0.28 + (pose.extra.browTilt ?? 0);
      for (const [id, pivot, turn] of [
        ["eyebrow_left", PIVOTS.browLeft, -browTurn],
        ["eyebrow_right", PIVOTS.browRight, browTurn],
      ] as const) {
        painter.save();
        painter.globalAlpha = browAlpha;
        painter.translate(
          pivot.x + parallax.browX,
          pivot.y + parallax.browY + browDy,
        );
        painter.rotate(turn);
        painter.translate(-pivot.x, -pivot.y);
        painter.drawImage(t[id]);
        painter.restore();
      }
    }

    painter.save();
    painter.translate(
      PIVOTS.hairSideLeft.x + parallax.hairSideLeftX,
      PIVOTS.hairSideLeft.y + parallax.hairSideY,
    );
    painter.rotate(Math.tanh(p.hairSideL * 0.13) * 0.15);
    painter.translate(-PIVOTS.hairSideLeft.x, -PIVOTS.hairSideLeft.y);
    this.#meshes.sideLeft.update({
      bendX: p.hairSideL * 19 + pose.wind * 15,
      waveAmp: 3.5 + Math.abs(pose.wind) * 5,
      wavePhase: pose.time * 6.0,
      tipBend: p.hairSideLTip * 24,
    });
    painter.drawMesh(t.hair_side_left, this.#meshes.sideLeft);
    painter.restore();

    painter.save();
    painter.translate(
      PIVOTS.hairSideRight.x + parallax.hairSideRightX,
      PIVOTS.hairSideRight.y + parallax.hairSideY,
    );
    painter.rotate(Math.tanh(p.hairSideR * 0.14) * 0.16);
    painter.translate(-PIVOTS.hairSideRight.x, -PIVOTS.hairSideRight.y);
    this.#meshes.sideRight.update({
      bendX: p.hairSideR * 22 + pose.wind * 17,
      waveAmp: 4 + Math.abs(pose.wind) * 5.5,
      wavePhase: pose.time * 5.4 + 0.6,
      tipBend: p.hairSideRTip * 26,
    });
    painter.drawMesh(t.hair_side_right, this.#meshes.sideRight);
    painter.restore();

    drawMoodMarks(painter, pose, hx, parallax);
  }

  // 顔の部品の点が体の空間のどこへ来るか。部品の奥行きのずれ、顔の曲げ、頭の変形の順にかける
  #faceToBody(
    hx: number,
    hy: number,
    parallax: HeadParallax,
    move: Move,
    headAt: { x: number; y: number; angle: number },
  ) {
    const scale = faceScale(hx, hy);
    const { head, neck } = PIVOTS;
    const cos = Math.cos(headAt.angle);
    const sin = Math.sin(headAt.angle);
    return ([x, y]: [number, number]): [number, number] => {
      const [wx, wy] = move(
        head.x + parallax.faceX + (x - head.x) * scale.x,
        head.y + parallax.faceY + (y - head.y) * scale.y,
      );
      const dx = wx - neck.x;
      const dy = wy - neck.y;
      return [headAt.x + dx * cos - dy * sin, headAt.y + dx * sin + dy * cos];
    };
  }
}
