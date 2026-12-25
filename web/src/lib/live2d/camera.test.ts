import { describe, expect, it } from "vitest";
import { cameraToPlace, frameOf } from "./camera";

describe("frameOf", () => {
  const SIZE = { width: 400, height: 600 };
  const CAMERA = { zoom: 1, panX: 0, panY: 0 };
  const centreOf = ({ scale, x, y }: ReturnType<typeof frameOf>) => [
    (SIZE.width / 2 - x) / scale,
    (SIZE.height / 2 - y) / scale,
  ];

  it("画面が 2 倍になると、絵も 2 倍の大きさで同じ場所に出る", () => {
    const small = frameOf(SIZE, CAMERA);
    const large = frameOf({ width: 800, height: 1200 }, CAMERA);
    expect(large.scale).toBeCloseTo(small.scale * 2);
    expect(large.x).toBeCloseTo(small.x * 2);
    expect(large.y).toBeCloseTo(small.y * 2);
  });

  it("縦に長い画面では、幅に合わせた大きさのまま広がらない", () => {
    const tall = frameOf({ ...SIZE, height: 6000 }, CAMERA);
    expect(tall.scale).toBeCloseTo(frameOf(SIZE, CAMERA).scale);
  });

  it("拡大しても、画面のまん中に映る絵の点は動かない", () => {
    const near = frameOf(SIZE, { ...CAMERA, zoom: 3 });
    const [x, y] = centreOf(frameOf(SIZE, CAMERA));
    expect(centreOf(near)[0]).toBeCloseTo(x);
    expect(centreOf(near)[1]).toBeCloseTo(y);
  });

  it("画面をずらした分だけ、絵がずれる", () => {
    const still = frameOf(SIZE, CAMERA);
    const moved = frameOf(SIZE, { ...CAMERA, panX: 30, panY: -20 });
    expect(moved.x - still.x).toBeCloseTo(30);
    expect(moved.y - still.y).toBeCloseTo(-20);
  });
});

describe("cameraToPlace", () => {
  it.each([
    { width: 468, height: 468 },
    { width: 900, height: 600 },
  ])(
    "指定した絵の点が、指定した位置と大きさに出る（$width x $height）",
    (size) => {
      const model = { x: 406, y: 292 };
      const screen = { x: 200, y: 250 };
      const camera = cameraToPlace({ size, model, screen, scale: 0.6 });

      const { scale, x, y } = frameOf(size, camera);

      expect(scale).toBeCloseTo(0.6);
      expect(x + model.x * scale).toBeCloseTo(screen.x);
      expect(y + model.y * scale).toBeCloseTo(screen.y);
    },
  );
});
