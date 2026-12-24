import { Rectangle, type Sprite, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";
import type { PartId } from "../character";
import { BlendedPhysics } from "../motionBlend";
import { createDefaultParams, EXPRESSIONS, PARTS } from "../rig/rig-config";
import { Face } from "./face";
import { Painter } from "./painter";
import { type Pose, stanceOf } from "./stance";

const LIPS = [
  [350, 360, 400],
  [390, 360, 400],
];

const textures = Object.fromEntries(
  PARTS.map(({ id }) => [
    id,
    new Texture({
      label: id,
      orig: new Rectangle(0, 0, 1024, 1024),
      trim: new Rectangle(0, 0, 10, 10),
    }),
  ]),
) as Record<PartId, Texture>;

const drawFace = (
  change: Partial<Pose>,
  extra: Partial<Pose["extra"]> = {},
) => {
  const pose = new BlendedPhysics().step(1 / 60, {
    params: createDefaultParams(),
    extra: { ...EXPRESSIONS[0].extra },
    activeMotion: null,
    autoBlink: false,
    mouseTrack: false,
    mouse: { x: 0, y: 0 },
  });
  const painter = new Painter();
  const face = new Face(textures, LIPS);
  painter.begin();
  const buffers = face.draw(
    painter,
    stanceOf({ ...pose, ...change, extra: { ...pose.extra, ...extra } }),
  );
  painter.end();
  const labels = painter.root.children
    .filter((child) => "texture" in child)
    .map((child) => (child as Sprite).texture.label);
  return { buffers, labels };
};

describe("Face", () => {
  it("とがらせた口のときは、ほかの口を描かない", () => {
    const { labels } = drawFace({ mouthOpen: 0 }, { poutMouth: 1 });
    expect(labels.filter((label) => label?.startsWith("mouth"))).toEqual([
      "mouth_pout",
    ]);
  });

  it("とがらせていても、口を開けば開いた口だけを描く", () => {
    const { labels } = drawFace({ mouthOpen: 0.8 }, { poutMouth: 1 });
    expect(labels).toContain("mouth3_lower");
    expect(labels).not.toContain("mouth_pout");
  });

  it("開いている目だけを、別に描くバッファとして返す", () => {
    const blink = { eyeLeftOpen: 0, eyeRightOpen: 0 };
    expect(drawFace({}).buffers).toHaveLength(2);
    expect(drawFace({ ...blink, eyeRightOpen: 1 }).buffers).toHaveLength(1);
    expect(drawFace(blink).buffers).toHaveLength(0);
  });

  it("閉じた目は、笑っていれば笑った形、そうでなければ閉じた形で描く", () => {
    const blink = { eyeLeftOpen: 0, eyeRightOpen: 0 };
    expect(drawFace(blink, { smileEye: 1 }).labels).toContain("eye_left_happy");
    expect(drawFace(blink, { smileEye: 0 }).labels).toContain(
      "eye_left_closed",
    );
  });
});
