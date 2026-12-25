import type { Texture } from "pixi.js";
import type { Point } from "../camera";
import type { KimonoPartId, PartId, Parts } from "../character";
import { KIMONO_LEFTOVERS } from "../rig/kimono-config";
import { clamp, clamp01 } from "../rig/math";
import { cutAway } from "../rig/neck-seam";
import { rectOf, rowsMesh } from "./meshes";
import type { Painter } from "./painter";
import { place } from "./placement";
import { type Pose, SIDES, type Side, type Stance } from "./stance";

type Textures = Record<PartId | KimonoPartId | "scarf_line", Texture>;
type CollarId = "scarf_collar" | "collar_raised_scarf_collar" | "scarf_line";
type Raised = Record<Side, boolean>;
type KimonoParts = Required<Parts>;

const DEGREE = Math.PI / 180;
const BOW_X = -11;
const COLLAR = { top: 413, belt: 516, slices: 12 };
const NECK = {
  color: "#e9dcd9",
  outline: "#48382f",
  width: 4,
  left: { chin: [356, 410], collar: [353.5, 432], follow: 0.2 },
  right: { chin: [460, 414], collar: [440, 445] },
} as const;
const SLEEVE_TURN = { shoulder: 1.65 * DEGREE, wrist: 18 * DEGREE };
const SLEEVES = {
  left: {
    sign: 1,
    key: "L",
    lowered: "arm_left_seamless",
    loweredX: -5,
    top: { x: 326, y: 462 },
    twist: 10,
    raised: { shoulder: { x: 335, y: 449 }, wrist: { x: 187, y: 364 } },
    both: { shoulder: { x: 335, y: 449 }, wrist: { x: 187, y: 364 } },
  },
  right: {
    sign: -1,
    key: "R",
    lowered: "arm_right_full",
    loweredX: 0,
    top: { x: 478, y: 464 },
    twist: 8,
    raised: { shoulder: { x: 488, y: 450 }, wrist: { x: 674, y: 373 } },
    both: { shoulder: { x: 504, y: 451 }, wrist: { x: 669, y: 374 } },
  },
} as const;

export const wearsKimono = (parts: Parts): parts is KimonoParts =>
  parts.bow !== undefined;

export const tidyKimono = (parts: KimonoParts): KimonoParts => {
  const ids = Object.keys(
    KIMONO_LEFTOVERS,
  ) as (keyof typeof KIMONO_LEFTOVERS)[];
  const tidied = ids.map((id) => [
    id,
    cutAway(parts[id], KIMONO_LEFTOVERS[id]),
  ]);
  return { ...parts, ...Object.fromEntries(tidied) };
};

export const raisedSides = (pose: Pose): Raised => ({
  left: pose.armSwitchL.alphaB > 0,
  right: pose.armSwitchR.alphaB > 0,
});

export const sleeveTurn = ({ pose, swing }: Stance, side: Side) => {
  const { sign, key } = SLEEVES[side];
  const wave = pose[`armWave${key}`];
  const elbow = pose[`elbow${key}`];
  const wrist = pose[`wrist${key}`];
  return {
    shoulder:
      SLEEVE_TURN.shoulder *
      Math.tanh(wave * 5 + sign * elbow * 2 + swing[`arm${key}`] * 0.8),
    wrist: SLEEVE_TURN.wrist * Math.tanh(wave + sign * (elbow + wrist) * 1.8),
  };
};

export const collarLean = (stance: Stance) => {
  const { pose, hx, hy, tilt, breathLift, follow } = stance;
  const x = hx * 5 + pose.bodyZ * 4 + tilt * 18;
  const y = breathLift - hy * 2 + follow.y * 0.5;
  return (atY: number): Point => {
    const share = clamp01((COLLAR.belt - atY) / (COLLAR.belt - COLLAR.top));
    return { x: x * share, y: y * share };
  };
};

const onCollar = (stance: Stance, [x, y]: readonly [number, number]) => {
  const { x: dx, y: dy } = collarLean(stance)(y);
  return [x + dx, y + dy] as const;
};

export const nape = (stance: Stance) => {
  const { chin, collar, follow } = NECK.left;
  const [chinX, top] = stance.toBody([...chin]);
  const [x, y] = onCollar(stance, collar);
  return { top: [x + (chinX - x) * follow, top], foot: [x, y] } as const;
};

export class Kimono {
  readonly #textures: Textures;
  readonly #collars;

  constructor(textures: Textures) {
    this.#textures = textures;
    const meshOf = (id: CollarId) =>
      rowsMesh(rectOf(textures[id]), COLLAR.slices);
    this.#collars = {
      scarf_collar: meshOf("scarf_collar"),
      collar_raised_scarf_collar: meshOf("collar_raised_scarf_collar"),
      scarf_line: meshOf("scarf_line"),
    };
  }

  drawBow(painter: Painter) {
    painter.drawImage(this.#textures.bow, BOW_X);
  }

  drawNeck(painter: Painter, stance: Stance) {
    const { top, foot } = nape(stance);
    const { chin, collar } = NECK.right;
    painter.save();
    painter.fillStyle = NECK.color;
    painter.beginPath();
    for (const [x, y] of [
      top,
      stance.toBody([...chin]),
      onCollar(stance, collar),
      foot,
    ])
      painter.lineTo(x, y);
    painter.closePath();
    painter.fill();
    painter.strokeStyle = NECK.outline;
    painter.lineWidth = NECK.width;
    painter.beginPath();
    painter.moveTo(...top);
    painter.lineTo(...foot);
    painter.stroke();
    painter.restore();
  }

  drawSkirt(painter: Painter, stance: Stance) {
    const raised = raisedSides(stance.pose);
    for (const side of SIDES)
      if (raised[side]) this.#drawRaisedSleeve(painter, side, stance, raised);
    painter.drawImage(
      this.#textures[raised.right ? "right_body_legs" : "body_legs"],
    );
  }

  drawTop(painter: Painter, stance: Stance) {
    const raised = raisedSides(stance.pose);
    this.drawCollar(
      painter,
      stance,
      raised.right ? "collar_raised_scarf_collar" : "scarf_collar",
    );
    for (const side of SIDES)
      if (!raised[side]) this.#drawLoweredSleeve(painter, side, stance);
  }

  drawCollar(painter: Painter, stance: Stance, id: CollarId) {
    const mesh = this.#collars[id];
    mesh.update(collarLean(stance));
    painter.drawMesh(this.#textures[id], mesh);
  }

  #drawRaisedSleeve(
    painter: Painter,
    side: Side,
    stance: Stance,
    raised: Raised,
  ) {
    const both = raised.left && raised.right;
    const { shoulder, wrist } = SLEEVES[side][both ? "both" : "raised"];
    const part = both
      ? (`both_armB_${side}` as const)
      : (`armB_${side}` as const);
    const turn = sleeveTurn(stance, side);
    painter.save();
    place(painter, shoulder, {
      ...collarLean(stance)(shoulder.y),
      rotate: turn.shoulder,
    });
    painter.drawImage(this.#textures[`${part}_upper`]);
    painter.save();
    place(painter, wrist, { rotate: turn.wrist });
    painter.drawImage(this.#textures[`${part}_hand`]);
    painter.restore();
    painter.drawImage(this.#textures[`${part}_fore`]);
    painter.restore();
  }

  #drawLoweredSleeve(painter: Painter, side: Side, stance: Stance) {
    const { sign, key, lowered, loweredX, top, twist } = SLEEVES[side];
    const { pose, swing } = stance;
    const lift = clamp(pose[`armRaise${key}`], -0.15, 0.58);
    const lean = collarLean(stance)(top.y);
    painter.save();
    place(painter, top, {
      x: lean.x + loweredX + pose.bodyZ * twist * 0.4,
      y: lean.y,
      rotate:
        sign * (lift * 0.44 + pose.breathAmt * 0.03) +
        Math.tanh(swing[`arm${key}`] * 0.12) * 0.12,
    });
    painter.drawImage(this.#textures[lowered]);
    painter.restore();
  }
}
