import { type Container, type Sprite, Texture } from "pixi.js";
import { describe, expect, it } from "vitest";
import { Painter } from "./painter";
import { around } from "./placement";

const PIVOT = { x: 100, y: 50 };

const pointOn = (sprite: Container, x: number, y: number) => {
  sprite.updateLocalTransform();
  const point = sprite.localTransform.apply({ x, y });
  return [point.x, point.y];
};

describe("around", () => {
  it("中心の点はずらした先へ、ほかの点はそのまわりに回って伸び縮みする", () => {
    const painter = new Painter();
    painter.begin();
    around(
      painter,
      PIVOT,
      { x: 5, y: -3, rotate: Math.PI / 2, scaleX: 2 },
      () => painter.drawImage(Texture.EMPTY),
    );
    painter.end();

    const [sprite] = painter.root.children as Sprite[];
    const [cx, cy] = pointOn(sprite, PIVOT.x, PIVOT.y);
    expect(cx).toBeCloseTo(105);
    expect(cy).toBeCloseTo(47);
    const [x, y] = pointOn(sprite, PIVOT.x + 10, PIVOT.y);
    expect(x).toBeCloseTo(105);
    expect(y).toBeCloseTo(67);
  });

  it("描き終えると、次の絵には元の置き方がかかる", () => {
    const painter = new Painter();
    painter.begin();
    around(painter, PIVOT, { x: 5, rotate: 1 }, () => {});
    painter.drawImage(Texture.EMPTY);
    painter.end();

    expect(pointOn(painter.root.children[0], 7, 9)).toEqual([7, 9]);
  });
});
