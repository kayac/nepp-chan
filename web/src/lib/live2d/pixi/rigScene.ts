import {
  FillGradient,
  ImageSource,
  Rectangle,
  TextStyle,
  Texture,
} from "pixi.js";
import { type Camera, frameOf, type Point, type Size } from "../camera";
import type { KimonoPartId, PartId, Parts } from "../character";
import { FORM_BOX } from "../rig/head-form";
import { clamp } from "../rig/math";
import { lipProfiles } from "../rig/mouth-rig";
import {
  drawJawLine,
  drawNeckStrip,
  drawScarfShade,
  splitNeckArt,
} from "../rig/neck-seam";
import { ARM_B_SHOW_AT, armBAngles } from "../rig/physics";
import { ARM_B_JOINTS, MODEL_SIZE, PIVOTS } from "../rig/rig-config";
import { Face } from "./face";
import { Kimono, tidyKimono, wearsKimono } from "./kimono";
import {
  headWarpMesh,
  neckMesh,
  rectOf,
  tailBend,
  verticalBend,
} from "./meshes";
import { PaintBuffer } from "./paintBuffer";
import { Painter } from "./painter";
import { around, place } from "./placement";
import { type Pose, SIDES, type Side, type Stance, stanceOf } from "./stance";

type Arm = ReturnType<typeof armOf>;
type TextureId = PartId | keyof ReturnType<typeof splitNeckArt>;
type Textures = Record<TextureId, Texture>;

const KIMONO_LINE_DROP = 14;

const HEAD_GRID = { cols: 12, rows: 11 };
const HEAD_BUF = { x: 160, y: 60, w: 480, h: 430 };
const NECK_CHIN = { x: 406, y: 436, bottom: 476, followX: 0.3 };
const SHADOW = { y: 1002, rx: 195, ry: 32 };
const ARMS = {
  left: {
    sign: 1,
    key: "L",
    pivot: PIVOTS.armLeft,
    lowered: "arm_left_seamless",
    shift: { twist: 10, out: -8, up: 18 },
  },
  right: {
    sign: -1,
    key: "R",
    pivot: PIVOTS.armRight,
    lowered: "arm_right_full",
    shift: { twist: 8, out: 12, up: 22 },
  },
} as const;
const ARM_VISIBLE = 0.01;
const SWAY = 26;
const MAX_BUFFER_RESOLUTION = 3;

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

const armOf = ({ pose, swing, breathLift }: Stance, side: Side) => {
  const { sign, key, pivot, shift } = ARMS[side];
  const raise = pose[`armRaise${key}`];
  const lift = clamp(raise, -0.15, ARM_B_SHOW_AT);
  return {
    raise,
    lift,
    shown: pose[`armSwitch${key}`],
    wave: pose[`armWave${key}`],
    elbow: pose[`elbow${key}`],
    wrist: pose[`wrist${key}`],
    swing: swing[`arm${key}`],
    breath: sign * pose.breathAmt * 0.03,
    shoulderAt: {
      x: pivot.x + pose.bodyZ * shift.twist + lift * shift.out,
      y: pivot.y + breathLift * 1.1 - lift * shift.up,
    },
  };
};

export class RigScene {
  readonly #textures: Textures;
  readonly #kimono: Kimono | null;
  readonly #painter = new Painter();
  readonly #headBuffer = new PaintBuffer(HEAD_BUF.w, HEAD_BUF.h);
  readonly #face: Face;
  readonly #meshes;
  readonly #shadow = new FillGradient({
    type: "radial",
    center: { x: 0, y: 0 },
    innerRadius: 10,
    outerCenter: { x: 0, y: 0 },
    outerRadius: SHADOW.rx,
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
  #buffers: readonly PaintBuffer[] = [];
  #resolution = 0;

  constructor(loaded: Parts) {
    const kimono = wearsKimono(loaded);
    const parts = kimono ? tidyKimono(loaded) : loaded;
    const textures = Object.fromEntries(
      Object.entries({
        ...parts,
        ...splitNeckArt({
          face_base: parts.face_base,
          scarf_collar: parts.scarf_collar,
          neck: parts.neck,
        }),
      }).map(([id, part]) => [id, textureOf(part)]),
    ) as Record<TextureId | KimonoPartId, Texture>;
    this.#textures = textures;
    this.#kimono = kimono ? new Kimono(textures) : null;
    this.#face = new Face(
      this.#textures,
      lipProfiles(parts.mouth3_upper, parts.mouth3_lower),
    );
    const rect = (id: TextureId) => rectOf(this.#textures[id]);
    this.#meshes = {
      tail: tailBend(rect("tail"), 545, 808, 44),
      hairBack: verticalBend(rect("hair_back"), 215, 398, 36),
      scarfTail: verticalBend(rect("scarf_tail"), 486, 652, 36),
      neck: neckMesh(rect("neck"), NECK_CHIN.y, NECK_CHIN.bottom),
      head: headWarpMesh(HEAD_BUF, FORM_BOX, HEAD_GRID.cols, HEAD_GRID.rows),
    };
  }

  get root() {
    return this.#painter.root;
  }

  get buffers() {
    return this.#buffers;
  }

  destroy() {
    for (const texture of Object.values(this.#textures)) texture.destroy(true);
    this.#headBuffer.destroy();
    this.#face.destroy();
    this.#shadow.destroy();
  }

  draw(pose: Pose, camera: Camera, size: Size, dpr: number) {
    const painter = this.#painter;
    const { scale, x, y } = frameOf(size, camera);
    const stance = stanceOf(pose);
    this.#setResolution(Math.min(MAX_BUFFER_RESOLUTION, scale * dpr));
    painter.begin();
    painter.transform(scale, 0, 0, scale, x, y);

    this.#drawShadow(pose);
    place(painter, PIVOTS.feet, {
      x: pose.bodyX * SWAY,
      y: pose.hopY,
      rotate: pose.bodyX * 0.085,
      scaleX: 1 - pose.squash * 0.65 + pose.breathAmt * 0.012,
      scaleY: 1 + pose.squash + pose.breathAmt * 0.014,
    });
    this.#drawTail(stance);
    if (this.#kimono) this.#drawInKimono(this.#kimono, stance);
    else this.#drawInScarf(stance);
    painter.end();
  }

  #drawInScarf(stance: Stance) {
    this.#drawBackOfHead(stance);
    this.#twisted(stance.pose, () => this.#drawBody(stance));
    this.#drawScarf(stance);
    this.#drawHead(stance);
    drawJawLine(this.#painter, stance.toBody, () =>
      this.#drawCollar(stance, this.#textures.scarf_line),
    );
  }

  #drawInKimono(kimono: Kimono, stance: Stance) {
    const painter = this.#painter;
    const { pose, toBody, drop } = stance;
    this.#twisted(pose, () => kimono.drawBow(painter));
    this.#drawBackOfHead(stance);
    this.#twisted(pose, () => kimono.drawSkirt(painter, stance));
    kimono.drawNeck(painter, stance);
    drawNeckStrip(painter, this.#textures.neck_strip, toBody);
    this.#twisted(pose, () => kimono.drawTop(painter, stance));
    this.#drawHead(stance);
    painter.save();
    painter.globalAlpha *= clamp(drop / KIMONO_LINE_DROP, 0, 1);
    drawJawLine(painter, toBody, () =>
      this.#twisted(pose, () =>
        kimono.drawCollar(painter, stance, "scarf_line"),
      ),
    );
    painter.restore();
  }

  #setResolution(resolution: number) {
    if (resolution === this.#resolution) return;
    this.#resolution = resolution;
    this.#headBuffer.resize(resolution);
    this.#face.resize(resolution);
  }

  #drawShadow(pose: Pose) {
    const painter = this.#painter;
    painter.save();
    painter.translate(PIVOTS.feet.x + pose.bodyX * SWAY * 0.35, SHADOW.y);
    painter.scale(Math.max(0.55, 1 + pose.hopY / 220), 1);
    painter.fillStyle = this.#shadow;
    painter.beginPath();
    painter.ellipse(0, 0, SHADOW.rx, SHADOW.ry, 0, 0, Math.PI * 2);
    painter.fill();
    painter.restore();
  }

  #drawTail({ pose, swing }: Stance) {
    const { tail } = this.#meshes;
    tail.update({
      bendY: -swing.tail * 22,
      bendX: swing.tail * 18 + pose.wind * 16,
      waveAmp: 7 + Math.abs(pose.wind) * 7,
      wavePhase: pose.time * 4.2,
    });
    const placement = {
      x: pose.bodyZ * -10,
      rotate: Math.tanh(swing.tail * 0.2) * 0.22 - pose.bodyZ * 0.09,
    };
    around(this.#painter, PIVOTS.tail, placement, () =>
      this.#painter.drawMesh(this.#textures.tail, tail),
    );
  }

  #drawBackOfHead({ pose, swing, hx, hy, head }: Stance) {
    const painter = this.#painter;
    const t = this.#textures;
    const { hairBack } = this.#meshes;
    hairBack.update({
      bendX: swing.hairBack * 16 + pose.wind * 12,
      waveAmp: 3.5 + Math.abs(pose.wind) * 4.5,
      wavePhase: pose.time * 5,
      tipBend: swing.hairBackTip * 20,
    });
    const hair = {
      x: -hx * 3.5,
      y: hy * 2.5,
      rotate: Math.tanh(swing.hairBack * 0.12) * 0.14,
    };
    const { earDroop } = pose.extra;
    const ear = { x: hx * 1.5, y: -hy * 1.5 + earDroop * 30 };
    const earTurn = Math.tanh(swing.ear * 0.2) * 0.2 - hy * 0.05 - earDroop;

    around(painter, PIVOTS.neck, head, () => {
      painter.drawImage(t.hair_back_base, -hx * 5, -hy * 2);
      around(painter, PIVOTS.hairBack, hair, () =>
        painter.drawMesh(t.hair_back, hairBack),
      );
      around(painter, PIVOTS.earLeft, { ...ear, rotate: earTurn }, () =>
        painter.drawImage(t.ear_left),
      );
      around(painter, PIVOTS.earRight, { ...ear, rotate: -earTurn }, () =>
        painter.drawImage(t.ear_right),
      );
    });
  }

  #twisted({ bodyZ }: Pose, draw: () => void) {
    const painter = this.#painter;
    const { x, y } = PIVOTS.waist;
    painter.save();
    painter.translate(x, y);
    painter.transform(1 - Math.abs(bodyZ) * 0.065, 0, bodyZ * 0.055, 1, 0, 0);
    painter.translate(-x, -y);
    draw();
    painter.restore();
  }

  #drawBody(stance: Stance) {
    const arms = {
      left: armOf(stance, "left"),
      right: armOf(stance, "right"),
    };
    const leftRaised = arms.left.shown.alphaB > ARM_VISIBLE;
    const rightRaised = arms.right.shown.alphaB > ARM_VISIBLE;
    const rightInFront = rightRaised && !leftRaised;

    if (leftRaised) this.#drawRaisedArm("left", arms.left);
    if (rightRaised && !rightInFront) this.#drawRaisedArm("right", arms.right);
    this.#painter.drawImage(this.#textures.body_legs);
    this.#drawNeck(stance);
    for (const side of SIDES) this.#drawLoweredArm(side, arms[side]);
    if (rightInFront) this.#drawRaisedArm("right", arms.right);
    this.#drawScarfTail(stance);
  }

  #drawRaisedArm(side: Side, arm: Arm) {
    const painter = this.#painter;
    const { sign } = ARMS[side];
    const { shoulder, elbow, wrist } = ARM_B_JOINTS[side];
    const angles = armBAngles(arm.raise);
    painter.save();
    painter.globalAlpha *= arm.shown.alphaB;
    place(painter, shoulder, {
      x: arm.shoulderAt.x - shoulder.x,
      y: arm.shoulderAt.y - shoulder.y,
      rotate:
        sign * angles.shoulder +
        arm.wave +
        Math.tanh(arm.swing * 0.14) * 0.14 +
        arm.breath,
    });
    painter.drawImage(this.#textures[`armB_${side}_upper`]);
    place(painter, elbow, {
      rotate: sign * clamp(angles.elbow + arm.elbow, -0.4, 2.1),
    });
    painter.drawImage(this.#textures[`armB_${side}_fore`]);
    place(painter, wrist, {
      rotate: sign * clamp(angles.wrist + arm.wrist, -0.52, 0.52),
    });
    painter.drawImage(this.#textures[`armB_${side}_hand`]);
    painter.restore();
  }

  #drawLoweredArm(side: Side, arm: Arm) {
    if (arm.shown.alphaA <= ARM_VISIBLE) return;
    const painter = this.#painter;
    const { sign, pivot, lowered } = ARMS[side];
    painter.save();
    painter.globalAlpha *= arm.shown.alphaA;
    place(painter, pivot, {
      x: arm.shoulderAt.x - pivot.x,
      y: arm.shoulderAt.y - pivot.y,
      rotate:
        sign * arm.lift * 0.44 +
        Math.tanh(arm.swing * 0.12) * 0.12 +
        arm.breath,
    });
    painter.drawImage(this.#textures[lowered]);
    painter.restore();
  }

  #drawNeck({ hx, hy, move, neck }: Stance) {
    const painter = this.#painter;
    const { x, y, followX } = NECK_CHIN;
    const [movedX, movedY] = move(x, y);
    const body = { x: hx * 4, y: -hy * 3 };
    const chinX = hx * 6 + movedX - x;
    const chin = {
      x: body.x + (chinX - body.x) * followX,
      y: -hy * 4.5 + movedY - y,
    };
    this.#meshes.neck.update(chin, body);
    painter.save();
    painter.translate(neck.x, neck.y);
    painter.drawMesh(this.#textures.neck, this.#meshes.neck);
    painter.restore();
  }

  #drawScarfTail({ pose, swing, breathLift, follow }: Stance) {
    const { scarfTail } = this.#meshes;
    scarfTail.update({
      bendX: swing.scarfTail * 22 + pose.wind * 18,
      waveAmp: 4 + Math.abs(pose.wind) * 6,
      wavePhase: pose.time * 5.8,
      tipBend: 0,
    });
    const placement = {
      x: pose.bodyZ * 10,
      y: breathLift + follow.tailY,
      rotate: Math.tanh(swing.scarfTail * 0.24) * 0.28 + pose.bodyZ * 0.08,
    };
    around(this.#painter, PIVOTS.scarfTail, placement, () =>
      this.#painter.drawMesh(this.#textures.scarf_tail, scarfTail),
    );
  }

  #drawScarf(stance: Stance) {
    const { toBody, drop } = stance;
    drawNeckStrip(this.#painter, this.#textures.neck_strip, toBody);
    this.#drawCollar(stance, this.#textures.scarf_collar);
    drawScarfShade(this.#painter, toBody, drop, () =>
      this.#drawCollar(stance, this.#textures.scarf_shade),
    );
  }

  #drawCollar(stance: Stance, texture: Texture) {
    const { pose, hx, hy, tilt, breathLift, follow } = stance;
    const placement = {
      x: hx * 5 + pose.bodyZ * 8,
      y: breathLift - hy * 2 + follow.y,
      rotate: tilt * 0.25 + follow.rotate,
      scaleX: 1 + pose.breathAmt * 0.015,
      scaleY: 1 + pose.breathAmt * 0.01,
    };
    this.#twisted(pose, () =>
      around(this.#painter, PIVOTS.scarfCollar, placement, () =>
        this.#painter.drawImage(texture),
      ),
    );
  }

  #drawHead(stance: Stance) {
    const painter = this.#painter;
    around(painter, PIVOTS.neck, stance.head, () => {
      if (stance.turned) this.#drawWarpedFace(stance);
      else this.#buffers = this.#face.draw(painter, stance);
      this.#drawBeret(stance);
      this.#drawSleepZzz(stance.pose);
    });
  }

  #drawWarpedFace(stance: Stance) {
    const { painter, image } = this.#headBuffer;
    painter.begin();
    painter.translate(-HEAD_BUF.x, -HEAD_BUF.y);
    const eyes = this.#face.draw(painter, stance);
    painter.end();
    this.#buffers = [...eyes, this.#headBuffer];
    this.#meshes.head.update(stance.move);
    this.#painter.drawMesh(image, this.#meshes.head);
  }

  #drawBeret({ pose, swing, parallax }: Stance) {
    const bounce = clamp(swing.beretBounce * 0.07, -0.1, 0.1);
    const placement = {
      x: parallax.beretX + Math.tanh(swing.beret * 0.4) * 6,
      y: parallax.beretY + Math.tanh(swing.beretBounce * 0.5) * 7,
      rotate: Math.tanh(swing.beret * 0.08) * 0.08 + pose.wind * 0.025,
      scaleX: 1 - bounce * 0.5,
      scaleY: 1 + bounce,
    };
    around(this.#painter, PIVOTS.beret, placement, () =>
      this.#painter.drawImage(this.#textures.beret),
    );
  }

  #drawSleepZzz({ time, extra: { sleepZzz: alpha } }: Pose) {
    if (alpha <= 0.02) return;
    const painter = this.#painter;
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
}
