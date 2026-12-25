import {
  type Container,
  Graphics,
  MeshSimple,
  Point,
  type Sprite,
  Texture,
} from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Painter } from "./painter";

const texture = () => new Texture({ source: Texture.WHITE.source });
const at = (display: Container, x: number, y: number) => {
  const { x: gx, y: gy } = display.toGlobal(new Point(x, y));
  return [Math.round(gx * 1000) / 1000, Math.round(gy * 1000) / 1000];
};
const shown = (container: Container) =>
  container.children.filter((child) => child.visible);
const frame = (painter: Painter, draw: () => void) => {
  painter.begin();
  draw();
  painter.end();
};
const triangle = (painter: Painter, size = 10) => {
  painter.beginPath();
  painter.moveTo(0, 0);
  painter.lineTo(size, 0);
  painter.lineTo(0, size);
  painter.closePath();
};

afterEach(() => vi.restoreAllMocks());

describe("変形", () => {
  it("重ねた変形のとおりに絵を置く", () => {
    const painter = new Painter();

    frame(painter, () => {
      painter.translate(10, 20);
      painter.rotate(Math.PI / 2);
      painter.scale(2, 1);
      painter.drawImage(texture(), 3, 0);
    });

    expect(at(shown(painter.root)[0], 1, 0)).toEqual([10, 28]);
  });

  it("transform は今の変形に掛け合わせる", () => {
    const painter = new Painter();

    frame(painter, () => {
      painter.translate(5, 0);
      painter.transform(1, 0, 0.5, 1, 0, 0);
      painter.drawImage(texture());
    });

    expect(at(shown(painter.root)[0], 0, 10)).toEqual([10, 10]);
  });

  it("restore で、save した時の変形・透明度・合成・塗りの設定に戻る", () => {
    const painter = new Painter();
    const [inner, outer] = [texture(), texture()];

    frame(painter, () => {
      painter.fillStyle = "#ff0000";
      painter.save();
      painter.translate(50, 0);
      painter.globalAlpha *= 0.5;
      painter.globalCompositeOperation = "destination-out";
      painter.fillStyle = "#00ff00";
      painter.drawImage(inner);
      painter.restore();
      painter.drawImage(outer);
    });

    const [a, b] = shown(painter.root);
    expect([a.alpha, a.blendMode, at(a, 0, 0)]).toEqual([
      0.5,
      "erase",
      [50, 0],
    ]);
    expect([b.alpha, b.blendMode, at(b, 0, 0)]).toEqual([1, "normal", [0, 0]]);
    expect([painter.globalCompositeOperation, painter.fillStyle]).toEqual([
      "source-over",
      "#ff0000",
    ]);
  });
});

describe("並び", () => {
  it("同じ絵を 1 フレームに 2 回描くと、2 つの表示物になる", () => {
    const painter = new Painter();
    const image = texture();

    frame(painter, () => {
      painter.drawImage(image);
      painter.translate(0, -1);
      painter.drawImage(image);
    });

    expect(shown(painter.root)).toHaveLength(2);
  });

  it("描いた順に並べ、描かなかったものは隠す", () => {
    const painter = new Painter();
    const [a, b, c] = [texture(), texture(), texture()];
    const textureOf = (display: Container) => (display as Sprite).texture;

    frame(painter, () => {
      painter.drawImage(a);
      painter.drawImage(b);
      painter.drawImage(c);
    });
    frame(painter, () => {
      painter.drawImage(c);
      painter.drawImage(a);
    });

    expect(shown(painter.root).map(textureOf)).toEqual([c, a]);
  });

  it("前のフレームと同じ描き方なら、表示物を作り直さない", () => {
    const painter = new Painter();
    const image = texture();
    frame(painter, () => painter.drawImage(image));
    const first = shown(painter.root)[0];

    frame(painter, () => {
      painter.translate(4, 0);
      painter.drawImage(image);
    });

    expect(shown(painter.root)).toEqual([first]);
    expect(at(first, 0, 0)).toEqual([4, 0]);
  });

  it("メッシュは渡した頂点で描く", () => {
    const painter = new Painter();
    const vertices = new Float32Array([0, 0, 10, 0, 0, 10]);

    frame(painter, () =>
      painter.drawMesh(texture(), {
        vertices,
        uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
        indices: new Uint32Array([0, 1, 2]),
      }),
    );

    const [mesh] = shown(painter.root);
    expect(mesh).toBeInstanceOf(MeshSimple);
    expect((mesh as MeshSimple).vertices).toBe(vertices);
  });
});

describe("図形", () => {
  it("fill は、今の変形と塗りの色で図形を置く", () => {
    const painter = new Painter();

    frame(painter, () => {
      painter.translate(3, 4);
      painter.fillStyle = "#ffffff";
      triangle(painter);
      painter.fill();
    });

    const [shape] = shown(painter.root);
    expect(shape).toBeInstanceOf(Graphics);
    expect(at(shape, 0, 0)).toEqual([3, 4]);
    expect(shape.getLocalBounds().rectangle).toMatchObject({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    });
  });

  it("fill のあとの stroke は、同じ形をなぞる", () => {
    const painter = new Painter();

    frame(painter, () => {
      triangle(painter);
      painter.fill();
      painter.lineWidth = 2;
      painter.stroke();
    });

    const [fill, stroke] = shown(painter.root);
    expect(stroke.getLocalBounds().width).toBeGreaterThan(
      fill.getLocalBounds().width,
    );
  });

  it("ellipse は、指した角度の弧だけをなぞる", () => {
    const painter = new Painter();

    frame(painter, () => {
      painter.beginPath();
      painter.ellipse(0, 0, 30, 20, 0, 0, Math.PI, true);
      painter.closePath();
      painter.fill();
    });

    const { x, y, width, height } = shown(painter.root)[0].getLocalBounds();
    expect([x, y, width, height].map(Math.round)).toEqual([-30, -20, 60, 20]);
  });

  it("形も色も前のフレームと同じなら、図形を作り直さない", () => {
    const painter = new Painter();
    const clear = vi.spyOn(Graphics.prototype, "clear");
    const draw = (size: number) =>
      frame(painter, () => {
        triangle(painter, size);
        painter.fill();
      });

    draw(3);
    draw(3);
    draw(4);

    expect(clear).toHaveBeenCalledTimes(2);
  });
});

describe("切り抜き", () => {
  it("clip した範囲の絵だけを、その形で切り抜く", () => {
    const painter = new Painter();
    const [inside, outside] = [texture(), texture()];

    frame(painter, () => {
      painter.save();
      triangle(painter);
      painter.clip();
      painter.drawImage(inside);
      painter.restore();
      painter.drawImage(outside);
    });

    const [mask, group, after] = shown(painter.root);
    expect(mask).toBeInstanceOf(Graphics);
    expect(group.mask).toBe(mask);
    expect(shown(group)).toHaveLength(1);
    expect(after.mask).toBeFalsy();
  });

  it("clipToImage は、絵の不透明な所で切り抜く", () => {
    const painter = new Painter();
    const [sclera, iris] = [texture(), texture()];

    frame(painter, () => {
      painter.clipToImage(sclera, -5, -6);
      painter.drawImage(iris);
    });

    const [mask, group] = shown(painter.root);
    expect([(mask as Sprite).texture, at(mask, 0, 0)]).toEqual([
      sclera,
      [-5, -6],
    ]);
    expect(group.mask).toBe(mask);
    expect(shown(group).map((s) => (s as Sprite).texture)).toEqual([iris]);
  });
});
