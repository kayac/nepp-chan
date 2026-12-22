import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cameraToPlace } from "./camera";
import { BlendedPhysics } from "./motionBlend";
import { RigRenderer } from "./rig/renderer";
import { createDefaultParams, EXPRESSIONS } from "./rig/rig-config";

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// render() が最初に掛ける translate → scale → translate から、絵の点が出る位置を求める
const renderedPosition = (
  camera: ReturnType<typeof cameraToPlace>,
  size: { width: number; height: number },
  model: { x: number; y: number },
) => {
  const translate = vi.fn();
  const scale = vi.fn();
  const context = new Proxy(
    { translate, scale },
    {
      get: (target, key) =>
        Reflect.get(target, key) ?? (() => ({ addColorStop: () => {} })),
      set: () => true,
    },
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    getBoundingClientRect: () => size,
  };
  const pose = new BlendedPhysics().step(1 / 60, {
    params: createDefaultParams(),
    extra: EXPRESSIONS[0].extra,
    activeMotion: null,
    mouseTrack: false,
  });
  new RigRenderer(canvas).render({}, {}, pose, camera);
  const [[centerX, centerY], [originX, originY]] = translate.mock.calls;
  const [[scaleX]] = scale.mock.calls;
  return {
    x: centerX + (model.x + originX) * scaleX,
    y: centerY + (model.y + originY) * scaleX,
    scale: scaleX,
  };
};

it.each([
  { width: 468, height: 468 },
  { width: 900, height: 600 },
])(
  "実物の renderer で、指定した位置と大きさに出る（$width x $height）",
  (size) => {
    const model = { x: 406, y: 292 };
    const screen = { x: 200, y: 250 };
    const camera = cameraToPlace({ size, model, screen, scale: 0.6 });
    const actual = renderedPosition(camera, size, model);
    expect(actual.x).toBeCloseTo(screen.x);
    expect(actual.y).toBeCloseTo(screen.y);
    expect(actual.scale).toBeCloseTo(0.6);
  },
);
