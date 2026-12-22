import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createRecordingContext,
  type RecordingContext,
} from "~/test/recordingCanvas";
import { FEELINGS } from "../feelings";
import { BlendedPhysics } from "../motionBlend";
import { MOTION_BY_ID } from "./motions";
import { RigRenderer } from "./renderer";
import { createDefaultParams, EXPRESSIONS, PARTS } from "./rig-config";

const DT = 1 / 30;
const SECONDS = 4;

const image = (id: string) => ({
  id,
  width: 1024,
  height: 1024,
  naturalWidth: 8,
  naturalHeight: 460,
});
const images = Object.fromEntries(PARTS.map(({ id }) => [id, image(id)]));
const visible = Object.fromEntries(PARTS.map((p) => [p.id, p.visible]));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const contexts = new WeakMap<object, CanvasRenderingContext2D>();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    function (this: HTMLCanvasElement) {
      const context = contexts.get(this) ?? createRecordingContext();
      contexts.set(this, context);
      return context as never;
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const USUAL_BROW = `濃さ ${EXPRESSIONS[0].extra.browVisible} 大きさ 1,1`;

const createRenderer = () => {
  const renderer = new RigRenderer(document.createElement("canvas"));
  renderer.pendingSize = { width: 400, height: 600 };
  return renderer;
};
const createState = (activeMotion: string | null, headY = 0) => ({
  params: { ...createDefaultParams(), headY },
  extra: { ...EXPRESSIONS[0].extra },
  activeMotion,
  autoBlink: false,
  mouseTrack: false,
  mouse: { x: 0, y: 0 },
});
const CAMERA = { zoom: 1, panX: 0, panY: 0 };

const browsOf = (motionId: string) => {
  const renderer = createRenderer();
  const physics = new BlendedPhysics();
  const state = createState(motionId);
  physics.startMotion();
  for (let t = 0; t < SECONDS; t += DT) {
    const pose = physics.step(DT, state);
    renderer.render(images, visible, pose, CAMERA);
  }
  return [renderer.ctx, renderer.headCtx]
    .flatMap((ctx) => (ctx as RecordingContext).calls)
    .filter(
      ({ name, args }) =>
        name === "drawImage" &&
        [images.eyebrow_left, images.eyebrow_right].includes(args[0] as never),
    )
    .map(({ alpha, scale }) => `濃さ ${alpha} 大きさ ${scale}`);
};

describe("眉", () => {
  it.each([...MOTION_BY_ID.keys(), ...Object.keys(FEELINGS)])(
    "%s のあいだも、濃さと太さはふつうのまま",
    (motionId) => {
      const brows = browsOf(motionId);
      expect(brows.length).toBeGreaterThan(SECONDS / DT);
      expect([...new Set(brows)]).toEqual([USUAL_BROW]);
    },
  );
});

describe("首のつなぎ目", () => {
  it.each([0, -25])(
    "頭の上下が %s でも、首の帯はマフラーより先に、顎の線は顔より後に描く",
    (headY) => {
      const renderer = createRenderer();
      const pose = new BlendedPhysics().step(DT, createState(null, headY));
      const parts = {
        ...images,
        neck_strip: image("neck_strip"),
        scarf_line: image("scarf_line"),
        scarf_shade: image("scarf_shade"),
      };
      renderer.render(parts, visible, pose, CAMERA);
      const order = (renderer.ctx as unknown as RecordingContext).calls
        .filter(({ name }) => name === "drawImage")
        .map(({ args }) => (args[0] as { id?: string }).id);
      expect(
        order.filter((id) =>
          [
            "neck_strip",
            "scarf_collar",
            "scarf_shade",
            "beret",
            "scarf_line",
          ].includes(id ?? ""),
        ),
      ).toEqual([
        "neck_strip",
        "scarf_collar",
        "scarf_shade",
        "beret",
        "scarf_line",
      ]);
    },
  );
});
