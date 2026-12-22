import { describe, expect, it } from "vitest";
import { chinDrop, lineShape, scarfFollow, shadeShape } from "./neck-seam";
import { PIVOTS } from "./rig-config";

type Point = [number, number];

const down =
  (by: number) =>
  ([x, y]: Point): Point => [x, y + by];
const heightOf = (points: Point[]) => {
  const half = points.length / 2;
  return points
    .slice(0, half)
    .map(([, y], i) => points[points.length - 1 - i][1] - y);
};

describe("chinDrop", () => {
  it("体ごとの上下（呼吸）は、顎が下がった量に数えない", () => {
    expect(chinDrop(down(-6), -6)).toBe(0);
    expect(chinDrop(down(24), -6)).toBe(30);
  });
});

describe("scarfFollow", () => {
  it("頭が動いていなければ、マフラーも動かない", () => {
    const { y, rotate, tailY } = scarfFollow(0, 0);
    expect([y, rotate, tailY].map(Math.abs)).toEqual([0, 0, 0]);
  });

  it.each([60, 20, -10])(
    "顎が %s 動くとき、同じ向きへ、顎より小さく動く",
    (drop) => {
      const ratio = scarfFollow(drop, 0).y / drop;
      expect(ratio).toBeGreaterThan(0);
      expect(ratio).toBeLessThan(1);
    },
  );

  it.each([
    { drop: -10, tilt: 0 },
    { drop: 0, tilt: -0.24 },
    { drop: -10, tilt: -0.24 },
  ])(
    "首巻きが上がるとき（$drop, $tilt）、垂れの付け根が離れない",
    ({ drop, tilt }) => {
      const { y, rotate, tailY } = scarfFollow(drop, tilt);
      const root = {
        x: PIVOTS.scarfTail.x - PIVOTS.scarfCollar.x,
        y: PIVOTS.scarfTail.y - PIVOTS.scarfCollar.y,
      };
      const turned = root.x * Math.sin(rotate) + root.y * Math.cos(rotate);
      expect(Math.abs(y + turned - root.y - tailY)).toBeLessThan(1);
      expect(tailY).toBeLessThan(0);
    },
  );

  it("首巻きが下がるとき、垂れは動かさない", () => {
    expect(scarfFollow(40, 0).tailY).toBe(0);
  });
});

describe("shadeShape", () => {
  const depthAt = (drop: number) =>
    Math.max(...heightOf(shadeShape(down(drop), drop)));

  it("両端で厚みが 0 になる", () => {
    const heights = heightOf(shadeShape(down(0), 0));
    expect(heights[0]).toBeCloseTo(0);
    expect(heights[heights.length - 1]).toBeCloseTo(0);
  });

  it("顎が下がるほど厚くなるが、上限がある", () => {
    expect(depthAt(30)).toBeGreaterThan(depthAt(0));
    expect(depthAt(500)).toBeCloseTo(depthAt(200));
  });

  it("顎が上がっても、ふつうの厚みより薄くならない", () => {
    expect(depthAt(-30)).toBeCloseTo(depthAt(0));
  });
});

describe("lineShape", () => {
  it("両端は細く、中ほどは決めた太さになる", () => {
    const points = Array.from({ length: 11 }, (_, i): Point => [i * 10, 0]);
    const widths = heightOf(
      lineShape(points, { width: 5, tip: 2, taper: 0.2 }) as Point[],
    ).map(Math.abs);
    expect(widths[0]).toBeCloseTo(2);
    expect(widths[5]).toBeCloseTo(5);
    expect(widths[10]).toBeCloseTo(2);
  });
});
