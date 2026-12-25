import type { Texture } from "pixi.js";
import type { Point } from "../camera";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Mesh {
  vertices: Float32Array;
  uvs: Float32Array;
  indices: Uint32Array;
}

export type Move = (x: number, y: number) => [number, number];

export const rectOf = ({ trim }: Texture) => ({
  x: trim.x,
  y: trim.y,
  w: trim.width,
  h: trim.height,
});

const gridIndices = (across: number, down: number) => {
  const indices = new Uint32Array((across - 1) * (down - 1) * 6);
  let n = 0;
  for (let j = 0; j < down - 1; j++) {
    for (let i = 0; i < across - 1; i++) {
      const s0 = j * across + i;
      const s1 = s0 + 1;
      const s2 = s1 + across;
      const s3 = s0 + across;
      indices.set([s0, s1, s2, s0, s2, s3], n);
      n += 6;
    }
  }
  return indices;
};

const meshOf = (count: number, uvAt: (i: number) => [number, number]) => {
  const uvs = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) uvs.set(uvAt(i), i * 2);
  return { vertices: new Float32Array(count * 2), uvs };
};

const uvIn = (rect: Rect, x: number, y: number): [number, number] => [
  (x - rect.x) / rect.w,
  (y - rect.y) / rect.h,
];

interface VerticalBend {
  bendX: number;
  waveAmp: number;
  wavePhase: number;
  tipBend: number;
}

export const verticalBend = (
  rect: Rect,
  yStart: number,
  yEnd: number,
  slices: number,
) => {
  const span = Math.max(1, yEnd - yStart);
  const right = rect.x + rect.w;
  const yAt = (row: number) => yStart + (row / slices) * span;
  const mesh = meshOf((slices + 1) * 2, (i) =>
    uvIn(rect, i % 2 ? right : rect.x, yAt(i >> 1)),
  );
  const update = ({ bendX, waveAmp, wavePhase, tipBend }: VerticalBend) => {
    const bend = Math.tanh(bendX / 48) * 44;
    const tip = Math.tanh(tipBend / 34) * 30;
    const wave = Math.min(10, waveAmp);
    for (let row = 0; row <= slices; row++) {
      const t = row / slices;
      const dx =
        bend * t * t +
        tip * t * t * t +
        Math.sin(wavePhase - t * 2.6) * wave * t * t;
      const y = yAt(row);
      mesh.vertices.set([rect.x + dx, y, right + dx, y], row * 4);
    }
  };
  return { ...mesh, indices: gridIndices(2, slices + 1), update };
};

interface TailBend {
  bendY: number;
  bendX: number;
  waveAmp: number;
  wavePhase: number;
}

export const tailBend = (
  rect: Rect,
  xStart: number,
  xEnd: number,
  slices: number,
) => {
  const span = Math.max(1, xEnd - xStart);
  const bottom = rect.y + rect.h;
  const xAt = (column: number) => xStart + (column / slices) * span;
  const mesh = meshOf((slices + 1) * 2, (i) =>
    uvIn(rect, xAt(i >> 1), i % 2 ? bottom : rect.y),
  );
  const update = ({ bendY, bendX, waveAmp, wavePhase }: TailBend) => {
    const down = Math.tanh(bendY / 42) * 36;
    const side = Math.tanh(bendX / 42) * 32;
    const wave = Math.min(11, waveAmp);
    for (let column = 0; column <= slices; column++) {
      const t = column / slices;
      const c = t * t;
      const x =
        xAt(column) + side * c + Math.sin(wavePhase - t * 2.4) * wave * 0.4 * c;
      const dy = down * c + Math.cos(wavePhase - t * 2.7) * wave * c;
      mesh.vertices.set([x, rect.y + dy, x, bottom + dy], column * 4);
    }
  };
  return { ...mesh, indices: gridIndices(2, slices + 1), update };
};

export const neckMesh = (rect: Rect, top: number, bottom: number) => {
  const ys = [rect.y, top, bottom, rect.y + rect.h];
  const right = rect.x + rect.w;
  const mesh = meshOf(8, (i) => uvIn(rect, i % 2 ? right : rect.x, ys[i >> 1]));
  const update = (chin: Point, body: Point) => {
    ys.forEach((y, row) => {
      const { x: dx, y: dy } = row < 2 ? chin : body;
      mesh.vertices.set([rect.x + dx, y + dy, right + dx, y + dy], row * 4);
    });
  };
  return { ...mesh, indices: gridIndices(2, 4), update };
};

export const rowsMesh = (rect: Rect, slices: number) => {
  const right = rect.x + rect.w;
  const yAt = (row: number) => rect.y + (row / slices) * rect.h;
  const mesh = meshOf((slices + 1) * 2, (i) =>
    uvIn(rect, i % 2 ? right : rect.x, yAt(i >> 1)),
  );
  const update = (shiftAt: (y: number) => Point) => {
    for (let row = 0; row <= slices; row++) {
      const y = yAt(row);
      const { x: dx, y: dy } = shiftAt(y);
      mesh.vertices.set([rect.x + dx, y + dy, right + dx, y + dy], row * 4);
    }
  };
  return { ...mesh, indices: gridIndices(2, slices + 1), update };
};

export const headWarpMesh = (
  buffer: Rect,
  box: Rect,
  cols: number,
  rows: number,
) => {
  const lines = (
    from: number,
    size: number,
    count: number,
    outer: [number, number],
  ) => [
    outer[0],
    ...Array.from({ length: count + 1 }, (_, i) => from + (size * i) / count),
    outer[1],
  ];
  const xs = lines(box.x, box.w, cols, [buffer.x, buffer.x + buffer.w]);
  const ys = lines(box.y, box.h, rows, [buffer.y, buffer.y + buffer.h]);
  const across = xs.length;
  const mesh = meshOf(across * ys.length, (i) =>
    uvIn(buffer, xs[i % across], ys[Math.floor(i / across)]),
  );
  const update = (move: Move) => {
    ys.forEach((y, j) => {
      const inY = j > 0 && j < ys.length - 1;
      xs.forEach((x, i) => {
        const inside = inY && i > 0 && i < across - 1;
        mesh.vertices.set(inside ? move(x, y) : [x, y], (j * across + i) * 2);
      });
    });
  };
  return { ...mesh, indices: gridIndices(across, ys.length), update };
};
