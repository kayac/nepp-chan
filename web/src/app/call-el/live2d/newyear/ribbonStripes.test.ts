import { describe, expect, it } from "vitest";
import { ART } from "./artFrame";
import { ribbonStripes, type Side } from "./ribbonStripes";

const pointsOf = (path: string) =>
  [...path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({
    x: Number(x),
    y: Number(y),
  }));

const stripesOf = (path: string) => path.split("M").slice(1).map(pointsOf);

const allPoints = (side: Side, reach: number) => {
  const { red, white } = ribbonStripes(side, reach);
  return pointsOf(red + white);
};

describe("ribbonStripes", () => {
  it.each([0, 470, 2200])("左右に %i 伸ばすと、両端がそこに届く", (reach) => {
    const left = Math.min(...allPoints("left", reach).map(({ x }) => x));
    const right = Math.max(...allPoints("right", reach).map(({ x }) => x));
    expect(Math.abs(left + reach)).toBeLessThan(3);
    expect(Math.abs(right - ART.width - reach)).toBeLessThan(3);
  });

  it("赤と白が 1 本おきに並ぶ", () => {
    const { red, white } = ribbonStripes("right", 100);
    const reds = stripesOf(red);
    stripesOf(white).forEach((stripe, i) => {
      expect(stripe[0].x).toBeGreaterThan(reds[i][0].x);
      if (reds[i + 1]) expect(stripe[0].x).toBeLessThan(reds[i + 1][0].x);
    });
  });

  it("長く伸ばすと、しまを引き伸ばさずに本数を増やす", () => {
    const widthOf = (reach: number) => {
      const reds = stripesOf(ribbonStripes("right", reach).red);
      return reds[1][0].x - reds[0][0].x;
    };
    expect(widthOf(2200) / widthOf(0)).toBeCloseTo(1, 1);
  });

  it("画面の端に向かって細くなる", () => {
    const heightOf = (stripe: { x: number; y: number }[]) =>
      Math.hypot(stripe[0].x - stripe[11].x, stripe[0].y - stripe[11].y);
    const reds = stripesOf(ribbonStripes("left", 0).red);
    expect(heightOf(reds[0])).toBeLessThan(heightOf(reds[reds.length - 1]) / 2);
  });
});
