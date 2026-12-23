import { describe, expect, it } from "vitest";
import { cameraToPlace, frameOf } from "./camera";

describe("frameOf", () => {
  it("ふつうのカメラでは、画面のまん中に、画面へ収まる大きさで置く", () => {
    const { scale, x, y } = frameOf(
      { width: 940, height: 2080 },
      { zoom: 1, panX: 0, panY: 0 },
    );
    expect(scale).toBeCloseTo(0.94);
    expect(x + 465 * scale).toBeCloseTo(470);
    expect(y + 515 * scale).toBeCloseTo(1040);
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
