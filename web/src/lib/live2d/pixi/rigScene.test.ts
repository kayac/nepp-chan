import { type Container, Sprite, type Texture } from "pixi.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRecordingContext } from "~/test/recordingCanvas";
import {
  type Character,
  NEPPCHAN,
  NEPPCHAN_NEWYEAR,
  type Part,
  type Parts,
  partSources,
} from "../character";
import { FEELINGS } from "../feelings";
import { BlendedPhysics } from "../motionBlend";
import { MOTION_BY_ID } from "../rig/motions";
import { createDefaultParams, EXPRESSIONS } from "../rig/rig-config";
import { Painter } from "./painter";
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
  cutAway: (part: Part) => part,
}));

const partIdsOf = (character: Character) =>
  partSources(character).map(({ id }) => id);
const DT = 1 / 30;
const SIZE = { width: 400, height: 600 };
const CAMERA = { zoom: 1, panX: 0, panY: 0 };

const ids = new Map<unknown, string>();

const partOf = (id: string) => {
  const image = document.createElement("canvas");
  image.width = 8;
  image.height = 460;
  ids.set(image, id);
  return { image, at: { x: 0, y: 0 } } as unknown as Part;
};

const createScene = (character = NEPPCHAN) =>
  new RigScene(
    Object.fromEntries(
      partIdsOf(character).map((id) => [id, partOf(id)]),
    ) as Parts,
  );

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

beforeEach(() => {
  ids.clear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => createRecordingContext() as never,
  );
});

afterEach(() => vi.restoreAllMocks());

describe("首のつなぎ目", () => {
  it.each([0, -25])(
    "頭の上下が %s でも、首の帯はマフラーより先に、顎の線はマフラーの影より後に描く",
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

  it("正面なら目だけを、向けたら目のあとに頭も、別に描く", () => {
    expect(targetsAt(0)).toEqual(["目", "目"]);
    expect(targetsAt(-25)).toEqual(["目", "目", "頭"]);
  });
});

describe("読み込む部品", () => {
  it.each([
    ["ふだん", NEPPCHAN, []],
    ["年賀", NEPPCHAN_NEWYEAR, ["neck", "scarf_tail"]],
  ])(
    "%sは、消すための透明な絵のほかは、どれもいずれかの動きか表情で描く",
    (_, character, blank) => {
      const drawn = [
        vi.spyOn(Painter.prototype, "drawImage"),
        vi.spyOn(Painter.prototype, "drawMesh"),
      ];
      const scene = createScene(character);
      const states = [
        ...[...Object.keys(FEELINGS), ...MOTION_BY_ID.keys()].map((id) =>
          createState(id),
        ),
        ...EXPRESSIONS.map(({ params, extra }) => ({
          ...createState(null),
          params: { ...createDefaultParams(), ...params },
          extra,
        })),
      ];
      for (const state of states) {
        const physics = new BlendedPhysics();
        for (let i = 0; i < 150; i++) {
          const pose = physics.step(DT, state);
          if (i % 10 === 0) scene.draw(pose, CAMERA, SIZE, 1);
        }
      }
      const shown = new Set(
        drawn.flatMap(({ mock }) =>
          mock.calls.map(([texture]) => idOf({ texture })),
        ),
      );
      expect(partIdsOf(character).filter((id) => !shown.has(id))).toEqual(
        blank,
      );
    },
  );
});
