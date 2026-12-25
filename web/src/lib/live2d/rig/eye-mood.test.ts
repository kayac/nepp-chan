import { describe, expect, it } from "vitest";
import { createRecordingContext } from "~/test/recordingCanvas";
import {
  cutAboveLid,
  drawLoweredLid,
  lashAlpha,
  placeLid,
  wetEye,
} from "./eye-mood";

describe("cutAboveLid", () => {
  it.each([
    ["まぶたが上がったままなら、目を削らない", {}, 0],
    ["下がると、上側を削る", { lid: 0.3 }, 1],
    ["つり目でも、上側を削る", { lidTilt: -0.3 }, 1],
  ])("%s", (_, extra, cuts) => {
    const ctx = createRecordingContext();
    cutAboveLid(ctx, "left", extra);
    expect(ctx.calls.filter(({ name }) => name === "fill")).toHaveLength(cuts);
  });
});

describe("目を伏せる", () => {
  const PIVOT = { x: 0, y: 0 };
  const stroke = (castDown: number, open = 1) => {
    const ctx = createRecordingContext();
    drawLoweredLid(ctx, "left", {}, PIVOT, { castDown }, open);
    const alpha = ctx.calls.find(({ name }) => name === "drawImage")?.alpha;
    const y = ctx.calls.find(({ name }) => name === "translate")?.args[1];
    return { alpha: alpha ?? 0, y: Number(y) };
  };

  it.each([
    ["開いた目", 0, 1, 0],
    ["伏せた目", 1, 0, 1],
  ])("%sでは、まつげの線は 1 本だけ", (_, castDown, arched, lowered) => {
    expect(lashAlpha({ castDown })).toBe(arched);
    expect(stroke(castDown).alpha).toBe(lowered);
  });

  it.each(["left", "right"] as const)(
    "%s の目は、まつげの線と同じ高さ・同じ傾きで切り取る",
    (side) => {
      const place = (castDown: number) => {
        const extra = { castDown, lidTilt: 0.3 };
        const cut = createRecordingContext();
        cutAboveLid(cut, side, extra);
        const lash = createRecordingContext();
        drawLoweredLid(lash, side, {}, PIVOT, extra, 1);
        const of = (ctx: typeof cut, method: string) =>
          ctx.calls.find(({ name }) => name === method)?.args ?? [];
        expect(of(cut, "rotate")).toEqual(of(lash, "rotate"));
        return (
          Number(of(cut, "translate")[1]) - Number(of(lash, "translate")[1])
        );
      };
      expect(place(0.6)).toBeCloseTo(place(1));
    },
  );

  it("まばたきで、閉じた目の線の位置まで下りて消える", () => {
    expect(stroke(1, 1).y).toBeLessThan(stroke(1, 0.4).y);
    expect(stroke(1, 0.4).y).toBeLessThan(0);
    expect(stroke(1, 0).alpha).toBe(0);
  });
});

describe("wetEye", () => {
  it("うるんでいなければ何も描かない", () => {
    const ctx = createRecordingContext();
    wetEye(ctx, "left", 0);
    expect(ctx.calls).toEqual([]);
  });
});

describe("placeLid", () => {
  const place = (side: "left" | "right", lid: number, lidTilt: number) => {
    const ctx = createRecordingContext();
    placeLid(ctx, side, { lid, lidTilt });
    const argsOf = (name: string) =>
      ctx.calls.find((call) => call.name === name)?.args as number[];
    return { y: argsOf("translate")[1], angle: argsOf("rotate")[0] };
  };

  it("下げるほど、まつげの線が下へ動く", () => {
    const lashY = (lid: number) => place("left", lid, 0).y;
    expect(lashY(0)).toBeCloseTo(0);
    expect(lashY(0.6)).toBeGreaterThan(lashY(0.3));
  });

  it("たれ目は、左右の目が鏡合わせに傾く", () => {
    expect(place("left", 0.2, 0.3).angle).toBeCloseTo(
      -place("right", 0.2, 0.3).angle,
    );
    expect(place("right", 0.2, 0.3).angle).toBeGreaterThan(0);
  });
});
