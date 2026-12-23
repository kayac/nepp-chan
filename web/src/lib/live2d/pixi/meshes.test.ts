import { describe, expect, it } from "vitest";
import { headWarpMesh, neckMesh, tailBend, verticalBend } from "./meshes";

const RECT = { x: 100, y: 200, w: 50, h: 120 };
const round = (value: number) => Math.round(value * 1e4) / 1e4 + 0;
const points = (vertices: Float32Array) =>
  Array.from({ length: vertices.length / 2 }, (_, i) => [
    round(vertices[i * 2]),
    round(vertices[i * 2 + 1]),
  ]);
const rows = (vertices: Float32Array) => {
  const all = points(vertices);
  return Array.from({ length: all.length / 2 }, (_, i) => [
    all[i * 2],
    all[i * 2 + 1],
  ]);
};

describe("verticalBend", () => {
  const STILL = { bendX: 0, waveAmp: 0, wavePhase: 0, tipBend: 0 };

  it("曲げなければ、根元から先までの範囲が絵の元の位置に重なる", () => {
    const bend = verticalBend(RECT, 210, 310, 4);
    bend.update(STILL);

    expect(rows(bend.vertices).map(([[, y]]) => y)).toEqual([
      210, 235, 260, 285, 310,
    ]);
    expect(rows(bend.vertices)[0]).toEqual([
      [100, 210],
      [150, 210],
    ]);
    expect(points(bend.uvs)[0]).toEqual([0, round(10 / 120)]);
    expect(points(bend.uvs).at(-1)).toEqual([1, round(110 / 120)]);
  });

  it("根元は動かず、先へ行くほど大きく横へずれる", () => {
    const bend = verticalBend(RECT, 210, 310, 4);
    bend.update({ ...STILL, bendX: 20 });

    const shifts = rows(bend.vertices).map(([[x]]) => x - 100);
    expect(shifts[0]).toBe(0);
    expect(shifts).toEqual([...shifts].sort((a, b) => a - b));
    expect(shifts.at(-1)).toBeGreaterThan(10);
  });

  it("1 行の頂点は、そろって横へずれる", () => {
    const bend = verticalBend(RECT, 210, 310, 4);
    bend.update({ bendX: 20, waveAmp: 6, wavePhase: 1, tipBend: 9 });

    for (const [[left], [right]] of rows(bend.vertices))
      expect(right - left).toBeCloseTo(50);
  });

  it("強く曲げても、先のずれは頭打ちになる", () => {
    const bend = verticalBend(RECT, 210, 310, 4);
    bend.update({ ...STILL, bendX: 10_000 });

    const [[tipX]] = rows(bend.vertices).at(-1) ?? [];
    expect(tipX - 100).toBeCloseTo(44);
  });
});

describe("tailBend", () => {
  const STILL = { bendY: 0, bendX: 0, waveAmp: 0, wavePhase: 0 };

  it("曲げなければ、付け根から先までの範囲が絵の元の位置に重なる", () => {
    const tail = tailBend(RECT, 110, 140, 3);
    tail.update(STILL);

    expect(points(tail.vertices)).toEqual([
      [110, 200],
      [110, 320],
      [120, 200],
      [120, 320],
      [130, 200],
      [130, 320],
      [140, 200],
      [140, 320],
    ]);
    expect(points(tail.uvs)[0]).toEqual([10 / 50, 0]);
  });

  it("付け根は動かず、先の列ほど縦にずれ、1 列の頂点はそろって動く", () => {
    const tail = tailBend(RECT, 110, 140, 3);
    tail.update({ ...STILL, bendY: 30 });

    const drops = rows(tail.vertices).map(([[, top], [, bottom]]) => {
      expect(bottom - top).toBeCloseTo(120);
      return top - 200;
    });
    expect(drops[0]).toBe(0);
    expect(drops).toEqual([...drops].sort((a, b) => a - b));
    expect(drops.at(-1)).toBeGreaterThan(10);
  });
});

describe("neckMesh", () => {
  it("顎の線から上は顎と、首巻きの下から下は体と動き、間は伸び縮みしてつなぐ", () => {
    const neck = neckMesh(RECT, 240, 280);
    neck.update({ x: 3, y: -4 }, { x: 1, y: 2 });

    expect(rows(neck.vertices)).toEqual([
      [
        [103, 196],
        [153, 196],
      ],
      [
        [103, 236],
        [153, 236],
      ],
      [
        [101, 282],
        [151, 282],
      ],
      [
        [101, 322],
        [151, 322],
      ],
    ]);
    expect(points(neck.uvs).map(([, v]) => v)).toEqual([
      0,
      0,
      round(40 / 120),
      round(40 / 120),
      round(80 / 120),
      round(80 / 120),
      1,
      1,
    ]);
  });
});

describe("headWarpMesh", () => {
  const BUFFER = { x: 0, y: 0, w: 100, h: 80 };
  const BOX = { x: 20, y: 10, w: 60, h: 60 };

  it("頂点は、描き込んだバッファの同じ所を指す", () => {
    const head = headWarpMesh(BUFFER, BOX, 3, 3);
    head.update((x, y) => [x, y]);

    points(head.vertices).forEach(([x, y], i) => {
      expect(points(head.uvs)[i]).toEqual([round(x / 100), round(y / 80)]);
    });
  });

  it("箱の中は動かし方に従い、箱の外は動かさない", () => {
    const head = headWarpMesh(BUFFER, BOX, 3, 3);
    head.update((x, y) => [x + 5, y]);

    const moved = points(head.vertices).map(([x, y], i) => {
      const [u, v] = points(head.uvs)[i];
      return [round(x - u * 100), round(y - v * 80)];
    });
    const inside = points(head.uvs).map(
      ([u, v]) =>
        u * 100 >= 20 && u * 100 <= 80 && v * 80 >= 10 && v * 80 <= 70,
    );
    moved.forEach((shift, i) => {
      expect(shift).toEqual(inside[i] ? [5, 0] : [0, 0]);
    });
  });

  it("箱の中は格子に分け、ます目ごとに 2 枚の三角形で埋める", () => {
    const head = headWarpMesh(BUFFER, BOX, 3, 3);
    const cells = (3 + 2) * (3 + 2);
    expect(head.indices.length).toBe(cells * 2 * 3);
    expect(points(head.vertices)).toHaveLength((3 + 3) * (3 + 3));
  });
});
