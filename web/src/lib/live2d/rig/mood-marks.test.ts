import { describe, expect, it } from "vitest";
import { createRecordingContext } from "~/test/recordingCanvas";
import { drawMoodMarks } from "./mood-marks";

const NO_PARALLAX = {
  eyeX: 0,
  eyeY: 0,
  cheekX: 0,
  cheekY: 0,
  mouthX: 0,
  mouthY: 0,
};

const draw = (extra: object) => {
  const ctx = createRecordingContext();
  drawMoodMarks(ctx, { extra, time: 0 }, 0, NO_PARALLAX);
  return ctx.calls;
};
// 1 つの印は、形を 1 回だけ塗る
const marks = (extra: object) =>
  draw(extra).filter(({ name }) => name === "fill");

describe("drawMoodMarks", () => {
  it.each([
    ["値が無ければ何も描かない", {}, 0],
    ["汗は 1 粒", { sweat: 1 }, 1],
    ["涙は左右の目じりに 1 粒ずつ", { tears: 1 }, 2],
    ["落ちる涙は 1 粒増える", { tears: 1, tearFall: 0.5 }, 3],
    ["涙がたまっていなければ、落ちる涙も無い", { tearFall: 0.5 }, 0],
    ["ため息は 1 つ", { sigh: 1, sighRise: 0.5 }, 1],
  ])("%s", (_, extra, count) => {
    expect(marks(extra)).toHaveLength(count);
  });

  it("ため息は、口から離れながら大きくなる", () => {
    const at = (sighRise: number) => {
      const calls = draw({ sigh: 1, sighRise });
      const first = (wanted: string) =>
        Number(calls.find(({ name }) => name === wanted)?.args[0]);
      return { x: first("translate"), size: first("scale") };
    };
    expect(at(0.8).x).toBeLessThan(at(0.2).x);
    expect(at(0.8).size).toBeGreaterThan(at(0.2).size);
  });
});
