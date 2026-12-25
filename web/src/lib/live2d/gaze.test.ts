import { describe, expect, it } from "vitest";
import { addOffsets, type Gaze, movesEyes, OwnGaze } from "./gaze";

const FRAME = 1 / 60;

const seeded = (seed: number) => {
  let value = seed;
  return () => {
    value = (value * 16807) % 2147483647;
    return value / 2147483647;
  };
};

const watch = (
  own: OwnGaze,
  seconds: number,
  { gaze = "front" as Gaze, busy = false } = {},
) =>
  Array.from({ length: Math.round(seconds / FRAME) }, () =>
    own.step(FRAME, gaze, busy),
  );

type Looks = ReturnType<typeof watch>;

const eyesX = (looks: Looks) => looks.map(({ offsets }) => offsets.gazeX);
const widest = (looks: Looks) => Math.max(...eyesX(looks).map(Math.abs));

const glancesIn = (looks: Looks) => {
  const found: { at: number; side: number }[] = [];
  let away = false;
  for (const [at, x] of eyesX(looks).entries()) {
    if (!away && Math.abs(x) > 0.12) {
      found.push({ at, side: Math.sign(x) });
      away = true;
    } else if (Math.abs(x) < 0.05) away = false;
  }
  return found;
};

describe("ふだんの視線", () => {
  it("ほとんどは正面を見て、ときどき小さく外す", () => {
    const looks = watch(new OwnGaze(seeded(3)), 120);
    const ahead = eyesX(looks).filter((x) => Math.abs(x) < 0.05).length;
    expect(ahead / looks.length).toBeGreaterThan(0.7);
    expect(glancesIn(looks).length).toBeGreaterThan(10);
    expect(widest(looks)).toBeLessThan(0.45);
  });

  it("始めは正面を見ている", () => {
    const [first] = watch(new OwnGaze(seeded(3)), FRAME);
    expect(Object.values(first.offsets).some(Boolean)).toBe(false);
  });

  it("外す間隔はそろわない", () => {
    const glances = glancesIn(watch(new OwnGaze(seeded(3)), 300));
    const gaps = glances.slice(1).map(({ at }, i) => at - glances[i].at);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeGreaterThan(120);
  });

  it("同じ側へ外すのは、続けて 2 回まで", () => {
    const glances = glancesIn(watch(new OwnGaze(seeded(3)), 300));
    const sides = glances.map(({ side }) => (side > 0 ? "右" : "左")).join("");
    expect(sides).toMatch(/左/);
    expect(sides).not.toMatch(/右右右|左左左/);
  });

  it("表情が自分で目を動かしているあいだは、何も足さない", () => {
    const own = new OwnGaze(seeded(3));
    watch(own, 2, { busy: true });
    expect(widest(watch(own, 60, { busy: true }))).toBeLessThan(0.01);
  });
});

describe("考えるあいだの視線", () => {
  it.each([1, 2, 3, 4, 5])("すぐに横へ大きく外す（乱数 %i）", (seed) => {
    const looks = watch(new OwnGaze(seeded(seed)), 1, { gaze: "thinking" });
    expect(eyesX(looks).some((x) => x > 0.8 || x < -0.3)).toBe(true);
  });

  it("毎回同じ側にはならない", () => {
    const own = new OwnGaze(seeded(3));
    const ends = Array.from({ length: 8 }, () => {
      const x = eyesX(watch(own, 0.8, { gaze: "thinking" })).at(-1) ?? 0;
      watch(own, 2);
      return Math.sign(x);
    });
    expect(new Set(ends)).toEqual(new Set([-1, 1]));
  });

  it("話し始めたら正面に戻る", () => {
    const own = new OwnGaze(seeded(3));
    watch(own, 1.5, { gaze: "thinking" });
    watch(own, 0.5);
    expect(widest(watch(own, 1))).toBeLessThan(0.05);
  });

  it("返事が来ないまま長く待つときは、ふだんの視線に戻る", () => {
    const own = new OwnGaze(seeded(3));
    watch(own, 8, { gaze: "thinking" });
    const looks = watch(own, 30, { gaze: "thinking" });
    expect(glancesIn(looks).length).toBeGreaterThan(0);
    expect(widest(looks)).toBeLessThan(0.45);
  });
});

describe("押した所・ドラッグ中の所", () => {
  const pointedX = (looks: Looks) => looks.at(-1)?.pointed.x ?? 0;

  it("押しただけのときも見て、離すとゆっくり戻る", () => {
    const own = new OwnGaze(seeded(3));
    own.press({ x: 0.8, y: 0.2 });
    watch(own, FRAME);
    own.release();
    expect(pointedX(watch(own, 0.8))).toBeGreaterThan(0.75);
    expect(pointedX(watch(own, 0.5))).toBeGreaterThan(0.3);
    expect(pointedX(watch(own, 4))).toBeLessThan(0.01);
  });

  it("ドラッグ中は追い続け、自分では目を外さない", () => {
    const own = new OwnGaze(seeded(3));
    own.press({ x: 0.8, y: 0 });
    watch(own, 1);
    own.drag({ x: -0.8, y: 0 });
    const looks = watch(own, 20);
    expect(pointedX(looks)).toBeCloseTo(-0.8);
    expect(widest(looks)).toBeLessThan(0.01);
  });

  it("押していなければ、ポインターが動いても見ない", () => {
    const own = new OwnGaze(seeded(3));
    own.drag({ x: 0.8, y: 0.8 });
    own.release();
    expect(pointedX(watch(own, 1))).toBe(0);
  });
});

describe("movesEyes", () => {
  it.each(["sorrow", "ponder", "bashful", "guide_point", "look_around"])(
    "%s は自分で目を動かす",
    (id) => expect(movesEyes(id)).toBe(true),
  );

  it.each(["talk", "listen_lean", "breeze", "joy_bounce", null, "unknown"])(
    "%s は視線を足してよい",
    (id) => expect(movesEyes(id)).toBe(false),
  );
});

describe("addOffsets", () => {
  it("表情の頭と目の向きを残したまま、視線のずれを足す", () => {
    const face = { headX: -9, headY: 4, headZ: 7, gazeX: 0.4, gazeY: 0.1 };
    const offsets = { headX: 2, headY: -1, headZ: -3, gazeX: 0.2, gazeY: 0 };
    const params = addOffsets({ ...face, cheek: 0.7 }, offsets);
    expect(params.headX).toBe(-7);
    expect(params.headY).toBe(3);
    expect(params.headZ).toBe(4);
    expect(params.gazeX).toBeCloseTo(0.6);
    expect(params.gazeY).toBeCloseTo(0.1);
    expect(params.cheek).toBe(0.7);
  });
});
