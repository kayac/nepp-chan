import { describe, expect, it } from "vitest";
import { frameOf } from "~/lib/live2d/camera";
import {
  CIRCLE_IN_CANVAS,
  cameraFor,
  chinOf,
  frontRimClipPath,
  newyearCameraFor,
  newyearChinOf,
  popOutClipPath,
  shapeOf,
} from "./stageLayout";

const project = (
  side: number,
  point: { x: number; y: number },
  camera = cameraFor(sizeOf(side)),
) => {
  const { x, y, scale } = frameOf(sizeOf(side), camera);
  return { x: x + point.x * scale, y: y + point.y * scale };
};

const sizeOf = (side: number) => ({ width: side, height: side });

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
    expect(cameraFor(sizeOf(0))).toEqual({
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  });
});

describe("newyearCameraFor", () => {
  const SIDE = 600;
  const HANDS = [
    { x: 131, y: 284 },
    { x: 735, y: 321 },
  ];

  it("上げた手のひらが、丸窓のふちから画面の外まではみ出さない", () => {
    const center = share(CIRCLE_IN_CANVAS.left) + radius;
    for (const hand of HANDS) {
      const { x } = project(SIDE, hand, newyearCameraFor(sizeOf(SIDE)));
      expect(Math.abs(x / SIDE - center) / radius).toBeLessThan(1.036);
    }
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

describe("丸のふちの重ね方", () => {
  it("絵の切り口と手前のふちが、同じ高さから始まる", () => {
    const heights = [...popOutClipPath(0.15).matchAll(/% ([\d.]+)%/g)].map(
      ([, y]) => Number(y) / 100,
    );
    const clipFrom = Math.min(...heights.slice(2));
    const rimFrom = share(frontRimClipPath(0.15).replace("inset(", ""));
    expect(clipFrom).toBeCloseTo(circleTop + rimFrom * radius * 2, 3);
  });

  it("切り口を内側に寄せると、ふちの外にはみ出さない", () => {
    const heights = [...popOutClipPath(0.15, 0.985).matchAll(/% ([\d.]+)%/g)];
    expect(Math.max(...heights.map(([, y]) => Number(y)))).toBeLessThan(99.6);
  });
});

describe("newyearChinOf", () => {
  it("年賀の構図でも、ふだんと同じ顎の高さを指す", () => {
    const modelY = (framing: typeof cameraFor, chin: number) => {
      const { y, scale } = frameOf(sizeOf(600), framing(sizeOf(600)));
      return ((circleTop + chin * radius * 2) * 600 - y) / scale;
    };
    expect(modelY(newyearCameraFor, newyearChinOf(null, "large"))).toBeCloseTo(
      modelY(cameraFor, chinOf(null, "large")),
    );
  });
});

describe("chinOf", () => {
  it("しゅんとするあいだだけ、顎を低く見積もる", () => {
    const usual = chinOf(null, "large");
    expect(chinOf({ id: "joy_bounce" }, "large")).toBe(usual);
    expect(chinOf({ id: "shrink" }, "large")).toBeGreaterThan(usual);
  });

  it("中くらいの画面では、しゅんとしても吹き出しの場所が変わらない", () => {
    expect(chinOf(null, "medium")).toBe(chinOf({ id: "shrink" }, "medium"));
  });
});

describe("shapeOf", () => {
  it.each([
    ["背が低く横長なら、横向き", { width: 844, height: 500 }, "landscape"],
    [
      "背が低くても縦長なら、横向きにしない",
      { width: 360, height: 411 },
      "small",
    ],
    [
      "500px を超えたら、横長でも横向きにしない",
      { width: 844, height: 501 },
      "small",
    ],
    ["640px 未満は、小さい", { width: 390, height: 639 }, "small"],
    ["640px から、中くらい", { width: 390, height: 640 }, "medium"],
    ["840px まで、中くらい", { width: 1151, height: 840 }, "medium"],
    ["840px を超えたら、大きい", { width: 390, height: 841 }, "large"],
    [
      "幅が 1152px あれば、背が低めでも広い",
      { width: 1152, height: 501 },
      "wide",
    ],
    [
      "幅があっても背が低ければ、横向き",
      { width: 1152, height: 500 },
      "landscape",
    ],
  ])("%s", (_, size, shape) => {
    expect(shapeOf(size)).toBe(shape);
  });
});
