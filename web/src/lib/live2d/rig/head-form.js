export const FORM_BOX = { x: 191, y: 95, w: 430, h: 390 };
const N = 7;

const MIRRORED_RIGHT = [
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [-5, 0],
  ],
  [
    [-3, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [-10, 0],
  ],
  [
    [-8, 0],
    [5, 0],
    [3, 0],
    [-2, 0],
    [-14, 0],
  ],
  [
    [2, 0],
    [13, -2],
    [22, 0],
    [14, -2],
    [-3, 0],
  ],
];
const RIGHT = [
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [4, 0],
  ],
  [
    [2, 0],
    [0, 0],
    [0, 0],
    [2, 0],
    [6, 0],
  ],
  [
    [2, 0],
    [5, 0],
    [3, 0],
    [2, 0],
    [4, 0],
  ],
  [
    [4, 0],
    [12, -2],
    [18, 0],
    [12, -2],
    [2, 0],
  ],
];
const UP = [
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [2, -1],
    [0, -1],
    [0, -1],
    [0, -1],
    [-2, -1],
  ],
  [
    [2, -2],
    [1, -3],
    [0, -4],
    [-1, -3],
    [-2, -2],
  ],
];
const DOWN = [
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 0],
  ],
  [
    [3, 1],
    [0, 2],
    [0, 2],
    [0, 2],
    [-3, 1],
  ],
  [
    [3, 2],
    [1, 4],
    [0, 6],
    [-1, 4],
    [-3, 2],
  ],
];

const mirror = (form) =>
  form.map((row) =>
    row.map((_, i) => [
      -row[row.length - 1 - i][0],
      row[row.length - 1 - i][1],
    ]),
  );
const add = (a, b) =>
  a.map((row, j) => row.map(([x, y], i) => [x + b[j][i][0], y + b[j][i][1]]));
const ZERO = RIGHT.map((row) => row.map(() => [0, 0]));
const LEFT = mirror(MIRRORED_RIGHT);

const KEYS = [
  [add(LEFT, DOWN), DOWN, add(RIGHT, DOWN)],
  [LEFT, ZERO, RIGHT],
  [add(LEFT, UP), UP, add(RIGHT, UP)],
];

const padRing = (inner) => {
  const zeroRow = Array.from({ length: N }, () => [0, 0]);
  return [zeroRow, ...inner.map((row) => [[0, 0], ...row, [0, 0]]), zeroRow];
};

function blendKeys(hx, hy) {
  const ax = Math.max(-1, Math.min(1, hx)) + 1;
  const ay = Math.max(-1, Math.min(1, hy)) + 1;
  const i = Math.min(1, Math.floor(ax));
  const j = Math.min(1, Math.floor(ay));
  const tx = ax - i;
  const ty = ay - j;
  const w = [
    [(1 - tx) * (1 - ty), j, i],
    [tx * (1 - ty), j, i + 1],
    [(1 - tx) * ty, j + 1, i],
    [tx * ty, j + 1, i + 1],
  ];
  return ZERO.map((row, r) =>
    row.map((_, c) => {
      let dx = 0;
      let dy = 0;
      for (const [wt, kj, ki] of w) {
        if (wt === 0) continue;
        dx += wt * KEYS[kj][ki][r][c][0];
        dy += wt * KEYS[kj][ki][r][c][1];
      }
      return [dx, dy];
    }),
  );
}

const catmullRom = (p0, p1, p2, p3, t) =>
  0.5 *
  (2 * p1 +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);

export function headFormAt(hx, hy) {
  if (Math.abs(hx) < 1e-4 && Math.abs(hy) < 1e-4) return () => [0, 0];
  const grid = padRing(blendKeys(hx, hy));
  const at = (r, c, k) =>
    grid[Math.max(0, Math.min(N - 1, r))][Math.max(0, Math.min(N - 1, c))][k];
  return (x, y) => {
    const gx = ((x - FORM_BOX.x) / FORM_BOX.w) * (N - 1);
    const gy = ((y - FORM_BOX.y) / FORM_BOX.h) * (N - 1);
    if (gx <= 0 || gy <= 0 || gx >= N - 1 || gy >= N - 1) return [0, 0];
    const c = Math.floor(gx);
    const r = Math.floor(gy);
    const tx = gx - c;
    const ty = gy - r;
    const out = [0, 0];
    for (let k = 0; k < 2; k++) {
      const rows = [-1, 0, 1, 2].map((dr) =>
        catmullRom(
          at(r + dr, c - 1, k),
          at(r + dr, c, k),
          at(r + dr, c + 1, k),
          at(r + dr, c + 2, k),
          tx,
        ),
      );
      out[k] = catmullRom(rows[0], rows[1], rows[2], rows[3], ty);
    }
    return out;
  };
}
