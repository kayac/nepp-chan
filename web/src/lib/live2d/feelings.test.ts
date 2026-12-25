import { describe, expect, it } from "vitest";
import {
  createFeelingOutput,
  FEELINGS,
  faceOf,
  motionDuration,
} from "./feelings";

const at = (id: keyof typeof FEELINGS, t: number) => {
  const output = createFeelingOutput();
  FEELINGS[id].evaluate(t, output);
  return output;
};

describe("FEELINGS", () => {
  it.each([
    "serene",
    "sorrow",
    "shrink",
    "soothe",
    "letdown",
    "sorry",
    "bothered",
    "grave",
    "sulk",
  ] as const)("%s の口は、1 分続けても笑った形に戻らない", (id) => {
    for (let t = 1; t <= 60; t += 0.25)
      expect(at(id, t).mouthFrown).toBeGreaterThan(0.5);
  });

  it("すまなそうは、目を閉じたお辞儀をくり返し、あいだは目を開ける", () => {
    const frames = Array.from({ length: 200 }, (_, i) => at("sorry", i / 10));
    const bowing = frames.filter((o) => o.eyeCloseL > 0.9);
    const between = frames.filter((o) => o.eyeCloseL < 0.2);
    const deepest = Math.max(...bowing.map((o) => o.headY));
    expect(deepest).toBeLessThan(Math.min(...between.map((o) => o.headY)));
    const starts = frames.filter(
      (o, i) => o.eyeCloseL > 0.5 && frames[i - 1]?.eyeCloseL <= 0.5,
    );
    expect(starts.length).toBeGreaterThan(1);
  });

  it.each(["shrink", "sorrow", "letdown", "sorry"] as const)(
    "%s は、ほとんどの時間、目を伏せて頭を下げている",
    (id) => {
      const frames = Array.from({ length: 240 }, (_, i) => at(id, 1 + i / 20));
      const lowered = frames.filter(
        (o) => o.castDown > 0.8 && o.gazeY < -0.8 && o.headY < -15,
      );
      expect(lowered.length / frames.length).toBeGreaterThan(0.8);
    },
  );

  it.each(["shrink", "sorrow", "sorry"] as const)(
    "%s は、相手を見るときも目線が上を向かない",
    (id) => {
      for (let t = 0; t <= 20; t += 0.05)
        expect(at(id, t).gazeY).toBeLessThanOrEqual(0);
    },
  );

  it("悲しいは涙を落とし、ほかの顔は泣かない", () => {
    const tearful = (Object.keys(FEELINGS) as (keyof typeof FEELINGS)[]).filter(
      (id) =>
        Array.from({ length: 60 }, (_, i) => at(id, i / 10)).some(
          (o) => o.tears > 0 && o.tearFall > 0,
        ),
    );
    expect(tearful).toEqual(["sorrow"]);
  });

  it("慰めるは、おもに相手のほうを見て、うなずく", () => {
    const frames = Array.from({ length: 60 }, (_, i) =>
      at("soothe", 1 + i / 10),
    );
    const watching = frames.filter(
      ({ castDown, gazeX }) => castDown < 0.3 && Math.abs(gazeX) < 0.1,
    );
    expect(watching.length / frames.length).toBeGreaterThan(0.5);
    const heads = frames.map((o) => o.headY);
    expect(Math.max(...heads) - Math.min(...heads)).toBeGreaterThan(5);
  });

  it("おだやかは、ずっと相手を見て、目を伏せず、怒った傾きにもならない", () => {
    for (let t = 0; t <= 20; t += 0.05) {
      const { gazeX, castDown, eyeCloseL, lidTilt, browAdd, browTilt } = at(
        "serene",
        t,
      );
      expect({ gazeX, castDown, eyeCloseL }).toEqual({
        gazeX: 0,
        castDown: 0,
        eyeCloseL: 0,
      });
      expect(Math.min(lidTilt, browAdd, browTilt)).toBeGreaterThanOrEqual(0);
    }
  });

  it.each(Object.keys(FEELINGS) as (keyof typeof FEELINGS)[])(
    "%s は、ふつうの顔から始まる",
    (id) => {
      for (const value of Object.values(faceOf(at(id, 0))))
        expect(value).toBeCloseTo(0);
    },
  );
});

describe("motionDuration", () => {
  it.each(["startle", "wave_hello"])(
    "1 回で終わる %s は、終わるまでの秒数を返す",
    (id) => expect(motionDuration(id)).toBeGreaterThan(0),
  );

  it("続く動きは null を返す", () => {
    expect(motionDuration("sorrow")).toBeNull();
  });

  it("無い動きは undefined を返す", () => {
    expect(motionDuration("unknown")).toBeUndefined();
  });
});
