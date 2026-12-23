import { describe, expect, it } from "vitest";
import { frameOf } from "~/lib/live2d/camera";
import {
  CIRCLE_IN_CANVAS,
  cameraFor,
  chinOf,
  popOutClipPath,
} from "./stageLayout";

const project = (side: number, point: { x: number; y: number }) => {
  const size = { width: side, height: side };
  const { x, y, scale } = frameOf(size, cameraFor(size));
  return { x: x + point.x * scale, y: y + point.y * scale };
};

const share = (percent: string) => Number.parseFloat(percent) / 100;
const circleTop = share(CIRCLE_IN_CANVAS.top);
const radius = share(CIRCLE_IN_CANVAS.width) / 2;

const clipPoints = () =>
  [...popOutClipPath().matchAll(/([\d.]+)% ([\d.]+)%/g)].map(([, x, y]) => ({
    x: Number(x) / 100,
    y: Number(y) / 100,
  }));

describe("cameraFor", () => {
  const FACE = { x: 406, y: 292 };
  const BERET_TOP = { x: 452, y: 10 };

  it("画面の大きさが変わっても、顔の位置の割合が変わらない", () => {
    const small = project(300, FACE);
    const large = project(900, FACE);
    expect(large.x / 900).toBeCloseTo(small.x / 300);
    expect(large.y / 900).toBeCloseTo(small.y / 300);
  });

  it("帽子は丸の上へはみ出し、キャンバスの中に収まる", () => {
    const top = project(600, BERET_TOP).y / 600;
    expect(top).toBeLessThan(circleTop);
    expect(top).toBeGreaterThan(0);
  });

  it("大きさが決まる前は、絵を動かさない値を返す", () => {
    expect(cameraFor({ width: 0, height: 0 })).toEqual({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  });
});

describe("popOutClipPath", () => {
  const center = {
    x: share(CIRCLE_IN_CANVAS.left) + radius,
    y: circleTop + radius,
  };

  it("上は全幅を残す", () => {
    expect(clipPoints().slice(0, 2)).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
    ]);
  });

  it("肩より下は、どの点も丸のふちに乗る", () => {
    const arc = clipPoints().slice(3, -1);
    for (const { x, y } of arc) {
      expect(Math.hypot(x - center.x, y - center.y)).toBeCloseTo(radius, 3);
      expect(y).toBeGreaterThan(center.y);
    }
    expect(Math.max(...arc.map(({ y }) => y))).toBeCloseTo(1, 3);
  });
});

describe("chinOf", () => {
  it("しゅんとするあいだだけ、顎を低く見積もる", () => {
    const usual = chinOf(null);
    expect(chinOf({ id: "joy_bounce" })).toBe(usual);
    expect(chinOf({ id: "shrink" })).toBeGreaterThan(usual);
  });
});
