import { describe, expect, it } from "vitest";
import { frownLips } from "./frown-mouth";

// 口角の上がった口。左右の端が中央より上にある
const SMILE = [
  [330, 360, 365],
  [350, 372, 410],
  [370, 366, 427],
  [390, 373, 410],
  [410, 358, 365],
];
const OPEN = { drop: 1, width: 1 };

const cornerDrop = (lips: { upper: number }[]) =>
  (lips[0].upper + lips[4].upper) / 2 - lips[2].upper;

describe("frownLips", () => {
  it("0 なら、元の口のまま", () => {
    const lips: { x: number; upper: number; lower: number }[] = frownLips(
      SMILE,
      OPEN,
      { mouthFrown: 0 },
    );
    expect(lips.map(({ x, upper, lower }) => [x, upper, lower])).toEqual(SMILE);
  });

  it("1 なら、口角が中央より下がる", () => {
    expect(cornerDrop(frownLips(SMILE, OPEN, { mouthFrown: 0 }))).toBeLessThan(
      0,
    );
    expect(
      cornerDrop(frownLips(SMILE, OPEN, { mouthFrown: 1 })),
    ).toBeGreaterThan(5);
  });

  it.each([0, 0.3, 0.7, 1])(
    "変わる途中（%s）でも、下くちびるは上くちびるより上に来ない",
    (frown) => {
      for (const { upper, lower } of frownLips(SMILE, OPEN, {
        mouthFrown: frown,
      }))
        expect(lower).toBeGreaterThanOrEqual(upper);
    },
  );

  it("口の開きは、母音ごとの大きさに合わせて変わる", () => {
    const gap = (drop: number) => {
      const { upper, lower } = frownLips(
        SMILE,
        { drop, width: 1 },
        { mouthFrown: 1 },
      )[2];
      return lower - upper;
    };
    expect(gap(1)).toBeGreaterThan(gap(0.34) * 2);
  });

  it("すぼめると幅がせまくなる", () => {
    const span = (narrow: number) => {
      const lips = frownLips(SMILE, OPEN, {
        mouthFrown: 1,
        mouthNarrow: narrow,
      });
      return lips[4].x - lips[0].x;
    };
    expect(span(1)).toBeLessThan(span(0) * 0.6);
  });

  it("やわらげると口角が上がり、口を開くと上がり方が減る", () => {
    const corner = (drop: number) =>
      cornerDrop(
        frownLips(SMILE, { drop, width: 1 }, { mouthFrown: 1, mouthSoft: 1 }),
      );
    expect(corner(0)).toBeLessThan(0);
    expect(corner(1)).toBeGreaterThan(corner(0));
  });

  it("ふるえは、口を開くと弱まる", () => {
    const shake = (drop: number) => {
      const uppers = (mouthTremble: number): number[] =>
        frownLips(
          SMILE,
          { drop, width: 1 },
          { mouthFrown: 1, mouthTremble },
        ).map(({ upper }: { upper: number }) => upper);
      const still = uppers(0);
      return Math.max(...uppers(1).map((y, i) => Math.abs(y - still[i])));
    };
    expect(shake(1)).toBeLessThan(shake(0) * 0.5);
  });
});
