import { describe, expect, it, vi } from "vitest";
import { EMOTION_ACTS } from "./emotionMotions";
import { cameraFor, chinOf, popOutClipPath } from "./stageLayout";

vi.mock("~/lib/live2d/camera", () => ({
  cameraToPlace: (placement: object) => placement,
}));

const placementFor = (side: number) =>
  cameraFor({ width: side, height: side }) as unknown as {
    model: { x: number; y: number };
    screen: { x: number; y: number };
    scale: number;
  };

const project = (side: number, point: { x: number; y: number }) => {
  const { model, screen, scale } = placementFor(side);
  return {
    x: screen.x + (point.x - model.x) * scale,
    y: screen.y + (point.y - model.y) * scale,
  };
};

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
    const circleTop = 1 / 3;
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
  const center = { x: 0.5, y: 2 / 3 };
  const radius = 1 / 3;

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
    expect(chinOf(EMOTION_ACTS.joy && { id: EMOTION_ACTS.joy.motion })).toBe(
      usual,
    );
    expect(
      chinOf(EMOTION_ACTS.scolded && { id: EMOTION_ACTS.scolded.motion }),
    ).toBeGreaterThan(usual);
  });
});
