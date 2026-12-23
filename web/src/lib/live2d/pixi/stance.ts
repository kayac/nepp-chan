import type { BlendedPhysics } from "../motionBlend";
import { FORM_BOX, headFormAt } from "../rig/head-form";
import { chinDrop, scarfFollow } from "../rig/neck-seam";
import { PIVOTS } from "../rig/rig-config";
import type { Move } from "./meshes";

export type Pose = ReturnType<BlendedPhysics["step"]>;
export type Stance = ReturnType<typeof stanceOf>;
export type Side = "left" | "right";

type HairTips = Record<
  `${"hairFront" | "hairSideL" | "hairSideR" | "hairBack"}Tip`,
  number
>;
type Parallax = ReturnType<typeof parallaxFor>;

export const SIDES: readonly Side[] = ["left", "right"];

const WARP = {
  rx: FORM_BOX.w / 2,
  ry: FORM_BOX.h / 2,
  cx: FORM_BOX.x + FORM_BOX.w / 2,
  cy: FORM_BOX.y + FORM_BOX.h / 2,
  ampX: 40,
  ampY: 22,
  parallaxKeep: 0.5,
};
const FACING_FRONT = 0.004;
// 右を向くとき、右の横髪は下の顔と一緒に動かす。動かさないと右目にかぶる
const RIGHT_HAIR_FOLLOW = 8;
// 描かれた顔は少し左を向いているので、右は Head X +20 で向き切る。その先は割合を落として回し続ける
const X_KNEE = 20 / 30;
const X_RATE_PAST_KNEE = 0.25;

const turnX = (headX: number) => {
  const hx = headX / 30;
  return hx > X_KNEE ? X_KNEE + (hx - X_KNEE) * X_RATE_PAST_KNEE : hx;
};

const parallaxFor = (hx: number, hy: number, keep: number) => ({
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
});

const stay: Move = (x, y) => [x, y];

const warpMove = (hx: number, hy: number): Move => {
  const { cx, cy, rx, ry, ampX, ampY } = WARP;
  const form = headFormAt(hx, hy);
  return (x, y) => {
    const u = (x - cx) / rx;
    const v = (y - cy) / ry;
    const d = Math.max(0, 1 - u * u - v * v);
    const [fx, fy] = form(x, y);
    return [x + ampX * hx * d * d + fx, y - ampY * hy * d * d + fy];
  };
};

interface FaceAt {
  face: { x: number; y: number; scaleX: number; scaleY: number };
  move: Move;
  head: { x: number; y: number; rotate: number };
}

// かける順は、face.ts と rigScene.ts で顔を描く順に合わせる。ずれると、首の帯と顎の線が顔から外れる
const faceToBody = ({ face, move, head }: FaceAt) => {
  const { head: centre, neck } = PIVOTS;
  const cos = Math.cos(head.rotate);
  const sin = Math.sin(head.rotate);
  return ([x, y]: [number, number]): [number, number] => {
    const [wx, wy] = move(
      centre.x + face.x + (x - centre.x) * face.scaleX,
      centre.y + face.y + (y - centre.y) * face.scaleY,
    );
    const dx = wx - neck.x;
    const dy = wy - neck.y;
    return [
      neck.x + head.x + dx * cos - dy * sin,
      neck.y + head.y + dx * sin + dy * cos,
    ];
  };
};

const facePlacement = (hx: number, hy: number, parallax: Parallax) => ({
  x: parallax.faceX,
  y: parallax.faceY,
  scaleX: 1 - Math.abs(hx) * 0.04,
  scaleY: 1 - Math.abs(hy) * 0.025,
});

export const stanceOf = (pose: Pose) => {
  const hx = turnX(pose.headX);
  const hy = pose.headY / 30;
  const tilt = (pose.headZ * Math.PI) / 180;
  const turned = Math.abs(hx) > FACING_FRONT || Math.abs(hy) > FACING_FRONT;
  const move = turned ? warpMove(hx, hy) : stay;
  const parallax = parallaxFor(hx, hy, turned ? WARP.parallaxKeep : 1);
  const face = facePlacement(hx, hy, parallax);

  const breathLift = -pose.breathAmt * 6.5;
  const neckLift = breathLift * 1.15;
  const neck = { x: pose.bodyZ * 10, y: neckLift + pose.extra.headSink };
  const head = {
    x: neck.x + hx * 6,
    y: neck.y - hy * 4.5,
    rotate: tilt + pose.bodyZ * 0.06,
  };
  const toBody = faceToBody({ face, move, head });
  const drop = chinDrop(toBody, neckLift);

  return {
    pose,
    swing: pose.physics as Pose["physics"] & HairTips,
    hx,
    hy,
    tilt,
    turned,
    move,
    parallax,
    face,
    breathLift,
    neck,
    head,
    toBody,
    drop,
    follow: scarfFollow(drop, tilt),
  };
};
