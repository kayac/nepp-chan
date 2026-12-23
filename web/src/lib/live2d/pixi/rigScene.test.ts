import { type Container, Sprite, type Texture } from "pixi.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecordingContext } from "~/test/recordingCanvas";
import type { Parts } from "../character";
import { FEELINGS } from "../feelings";
import { BlendedPhysics } from "../motionBlend";
import { MOTION_BY_ID } from "../rig/motions";
import { createDefaultParams, EXPRESSIONS, PARTS } from "../rig/rig-config";
import { RigScene } from "./rigScene";

const NECK_PARTS = [
  "face_base",
  "neck_strip",
  "neck",
  "scarf_line",
  "scarf_shade",
];

vi.mock("../rig/neck-seam", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../rig/neck-seam")>()),
  splitNeckArt: () =>
    Object.fromEntries(NECK_PARTS.map((id) => [id, partOf(id)])),
}));

const DT = 1 / 30;
const SECONDS = 4;
const SIZE = { width: 400, height: 600 };
const CAMERA = { zoom: 1, panX: 0, panY: 0 };

const ids = new Map<unknown, string>();

const partOf = (id: string) => {
  const image = document.createElement("canvas");
  image.width = 8;
  image.height = 460;
  ids.set(image, id);
  return { image, at: { x: 0, y: 0 } } as unknown as Parts[string];
};

const createScene = () =>
  new RigScene(Object.fromEntries(PARTS.map(({ id }) => [id, partOf(id)])));

const createState = (activeMotion: string | null, headY = 0) => ({
  params: { ...createDefaultParams(), headY },
  extra: { ...EXPRESSIONS[0].extra },
  activeMotion,
  autoBlink: false,
  mouseTrack: false,
  mouse: { x: 0, y: 0 },
});

const shownSprites = (container: Container): Sprite[] =>
  container.children.flatMap((child) => {
    if (!child.visible) return [];
    return [
      ...(child instanceof Sprite ? [child] : []),
      ...shownSprites(child),
    ];
  });

const idOf = ({ texture }: { texture: Texture }) =>
  ids.get(texture.source.resource);

const areaOf = (sprite: Sprite) => {
  sprite.updateLocalTransform();
  const { a, b, c, d } = sprite.localTransform;
  return a * d - b * c;
};

beforeEach(() => {
  ids.clear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => createRecordingContext() as never,
  );
});

afterEach(() => vi.restoreAllMocks());

describe("眉", () => {
  it.each([...MOTION_BY_ID.keys(), ...Object.keys(FEELINGS)])(
    "%s でも、濃さと太さは変わらない",
    (motionId) => {
      const scene = createScene();
      const physics = new BlendedPhysics();
      const state = createState(motionId);
      physics.startMotion();
      for (let t = 0; t < SECONDS; t += DT) {
        scene.draw(physics.step(DT, state), CAMERA, SIZE, 1);
        const sprites = [
          scene.root,
          ...scene.buffers.map(({ painter }) => painter.root),
        ].flatMap(shownSprites);
        const nose = sprites.find((sprite) => idOf(sprite) === "nose");
        const brows = sprites.filter((sprite) =>
          idOf(sprite)?.startsWith("eyebrow_"),
        );
        expect(brows).toHaveLength(2);
        for (const brow of brows) {
          expect(brow.alpha).toBeCloseTo(EXPRESSIONS[0].extra.browVisible);
          expect(areaOf(brow)).toBeCloseTo(areaOf(nose as Sprite));
        }
      }
    },
  );
});

describe("首のつなぎ目", () => {
  it.each([0, -25])(
    "頭の上下が %s でも、首の帯はマフラーより先に、顎の線は顔より後に描く",
    (headY) => {
      const scene = createScene();
      const pose = new BlendedPhysics().step(DT, createState(null, headY));
      scene.draw(pose, CAMERA, SIZE, 1);

      const order = [
        "neck_strip",
        "scarf_collar",
        "scarf_shade",
        "beret",
        "scarf_line",
      ];
      expect(
        shownSprites(scene.root)
          .map(idOf)
          .filter((id) => order.includes(id ?? "")),
      ).toEqual(order);
    },
  );
});

describe("頭を向けたとき", () => {
  const targetsAt = (headY: number) => {
    const scene = createScene();
    const pose = new BlendedPhysics().step(DT, createState(null, headY));
    scene.draw(pose, CAMERA, SIZE, 1);
    return scene.buffers.map(({ painter }) =>
      shownSprites(painter.root).some((sprite) => idOf(sprite) === "nose")
        ? "頭"
        : "目",
    );
  };

  it("正面なら目だけを、向けたら目のあとに頭も、別に描いてから重ねる", () => {
    expect(targetsAt(0)).toEqual(["目", "目"]);
    expect(targetsAt(-25)).toEqual(["目", "目", "頭"]);
  });
});
