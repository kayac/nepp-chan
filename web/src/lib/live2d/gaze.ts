import type { Point } from "./camera";
import { feelingAt } from "./feelings";

export type Gaze = "front" | "thinking";

type Range = readonly [number, number];

interface Aside {
  after: Range;
  x: Range;
  y: Range;
  seconds: Range;
  lean: number;
}

const AHEAD: Point = { x: 0, y: 0 };
const GLANCE: Aside = {
  after: [2.4, 6.5],
  x: [0.18, 0.42],
  y: [-0.22, 0.2],
  seconds: [0.5, 1.2],
  lean: 0,
};
const PONDER: Aside = {
  after: [0.15, 0.45],
  x: [0.65, 0.95],
  y: [0.1, 0.45],
  seconds: [0.9, 2.3],
  lean: 0.3,
};
const PONDER_LIMIT = 7;
const CHECK_SECONDS: Range = [0.4, 0.8];
const CHECK_CHANCE = 0.3;

const HOLD_SECONDS = 0.9;

export const FOLLOW_RATE = 8;
const RETURN_RATE = 1.8;
const EYE_RATE = 14;
const HEAD_RATE = 4;

const approach = (from: number, to: number, rate: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-rate * dt));

export const approachPoint = (
  from: Point,
  to: Point,
  rate: number,
  dt: number,
) => ({
  x: approach(from.x, to.x, rate, dt),
  y: approach(from.y, to.y, rate, dt),
});

const offsetsOf = (eyes: Point, head: Point) => ({
  gazeX: eyes.x,
  gazeY: eyes.y,
  headX: head.x * 13,
  headY: head.y * 6,
  headZ: -head.x * 3,
});

type Offsets = ReturnType<typeof offsetsOf>;

export const addOffsets = <Params extends Offsets>(
  params: Params,
  offsets: Offsets,
) => ({
  ...params,
  headX: params.headX + offsets.headX,
  headY: params.headY + offsets.headY,
  headZ: params.headZ + offsets.headZ,
  gazeX: params.gazeX + offsets.gazeX,
  gazeY: params.gazeY + offsets.gazeY,
});

export class OwnGaze {
  private pressed = false;
  private holdLeft = 0;
  private target = AHEAD;
  private pointed = AHEAD;

  private thinkingFor = 0;
  private goal = AHEAD;
  private wait: number;
  private sides: number[] = [];
  private room = 1;
  private eyes = AHEAD;
  private head = AHEAD;

  constructor(private readonly random: () => number = Math.random) {
    this.wait = this.pick(GLANCE.after);
  }

  private get aside() {
    return this.thinkingFor > 0 && this.thinkingFor < PONDER_LIMIT
      ? PONDER
      : GLANCE;
  }

  press(at: Point) {
    this.pressed = true;
    this.target = at;
  }

  drag(at: Point) {
    if (this.pressed) this.target = at;
  }

  release() {
    if (!this.pressed) return;
    this.pressed = false;
    this.holdLeft = HOLD_SECONDS;
  }

  step(dt: number, gaze: Gaze, busy: boolean) {
    this.holdLeft = Math.max(0, this.holdLeft - dt);
    const pointing = this.pressed || this.holdLeft > 0;
    this.pointed = approachPoint(
      this.pointed,
      pointing ? this.target : AHEAD,
      pointing ? FOLLOW_RATE : RETURN_RATE,
      dt,
    );

    const before = this.aside;
    this.thinkingFor = gaze === "thinking" ? this.thinkingFor + dt : 0;
    this.wait -= dt;
    if (pointing || this.aside !== before) this.lookAhead(this.aside.after);
    else if (this.wait <= 0) this.lookElsewhere();

    this.room = approach(this.room, busy || pointing ? 0 : 1, 6, dt);
    const goal = { x: this.goal.x * this.room, y: this.goal.y * this.room };
    this.eyes = approachPoint(this.eyes, goal, EYE_RATE, dt);
    this.head = approachPoint(this.head, goal, HEAD_RATE, dt);
    return { pointed: this.pointed, offsets: offsetsOf(this.eyes, this.head) };
  }

  private lookAhead(seconds: Range) {
    this.goal = AHEAD;
    this.wait = this.pick(seconds);
  }

  private lookElsewhere() {
    const { after, x, y, seconds, lean } = this.aside;
    if (this.goal !== AHEAD) {
      if (this.aside === GLANCE) return this.lookAhead(after);
      if (this.random() < CHECK_CHANCE) return this.lookAhead(CHECK_SECONDS);
    }
    this.goal = { x: this.pickSide() * this.pick(x) + lean, y: this.pick(y) };
    this.wait = this.pick(seconds);
  }

  private pickSide() {
    const [before, last] = this.sides;
    const random = this.random() < 0.5 ? -1 : 1;
    const side = last && before === last ? -last : random;
    this.sides = [...this.sides, side].slice(-2);
    return side;
  }

  private pick([from, to]: Range) {
    return from + this.random() * (to - from);
  }
}

const MOVES_EYES_FROM = 0.35;
const SAMPLE_SECONDS = Array.from({ length: 40 }, (_, i) => i * 0.2);

export const movesEyes = (motionId: string | null) =>
  SAMPLE_SECONDS.some((t) => {
    const { gazeX, gazeY } = feelingAt(motionId, t);
    return Math.max(Math.abs(gazeX), Math.abs(gazeY)) > MOVES_EYES_FROM;
  });
