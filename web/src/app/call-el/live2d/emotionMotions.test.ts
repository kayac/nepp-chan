import { describe, expect, it } from "vitest";
import { motionDuration } from "~/lib/live2d/feelings";
import { EMOTION_ACTS, onceSeconds } from "./emotionMotions";

describe("EMOTION_ACTS", () => {
  it("割り当てた動きは、すべてある", () => {
    const missing = Object.values(EMOTION_ACTS).filter(
      (act) => act && motionDuration(act.motion) === undefined,
    );
    expect(missing).toEqual([]);
  });

  it("話し終わるまで続ける動きに、途中で終わるものは無い", () => {
    const cutOff = Object.values(EMOTION_ACTS).filter(
      (act) => act?.whileTalking && motionDuration(act.motion) !== null,
    );
    expect(cutOff).toEqual([]);
  });

  it("感情ごとに違う動きをする", () => {
    const motions = Object.values(EMOTION_ACTS).flatMap((act) =>
      act ? [act.motion] : [],
    );
    expect(new Set(motions).size).toBe(motions.length);
  });
});

describe("onceSeconds", () => {
  it("終わりのある動きは、その動きの長さだけ続ける", () => {
    expect(onceSeconds("wave_hello")).toBe(motionDuration("wave_hello"));
  });

  it("くり返す動きにも、やめるまでの長さがある", () => {
    expect(motionDuration("joy_bounce")).toBeNull();
    expect(onceSeconds("joy_bounce")).toBeGreaterThan(0);
  });
});
