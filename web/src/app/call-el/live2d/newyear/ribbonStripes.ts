import type { Point } from "~/lib/live2d/camera";
import { clamp } from "~/lib/live2d/rig/math";
import { ART } from "./artFrame";

export type Side = "left" | "right";

type Curve = [Point, Point, Point, Point];

const HALF_WIDTH = 10.5;
const SLANT = 21;
const STRIPE = 15 * Math.sqrt(1.5);
const STEPS = 240;
const CORNERS = [0, 1, 2, 3, 4, 5].map((corner) => corner / 5);

const RING_BOTTOM = { x: 470, y: 1110 };
const KNOT = { x: 190, y: 1063 };

const curvesOf = (side: Side, reach: number): Curve[] =>
  side === "left"
    ? [
        [
          { x: -reach, y: 1142 },
          { x: 40 - reach * 0.64, y: 1074 },
          { x: 115, y: 1054 },
          KNOT,
        ],
        [KNOT, { x: 265, y: 1072 }, { x: 365, y: 1110 }, RING_BOTTOM],
      ]
    : [
        [
          RING_BOTTOM,
          { x: 646, y: 1110 },
          { x: 895 + reach * 0.64, y: 941 },
          { x: ART.width + reach, y: 1058 },
        ],
      ];

const mix = (from: Point, to: Point, t: number) => ({
  x: from.x + (to.x - from.x) * t,
  y: from.y + (to.y - from.y) * t,
});

const pointOn = ([a, b, c, d]: Curve, t: number) => {
  const bend = mix(b, c, t);
  return mix(mix(mix(a, b, t), bend, t), mix(bend, mix(c, d, t), t), t);
};

const walkAlong = (curves: Curve[]) => {
  const points = curves.flatMap((curve) =>
    Array.from({ length: STEPS }, (_, step) => pointOn(curve, step / STEPS)),
  );
  points.push(curves[curves.length - 1][3]);
  const reached = [0];
  for (let i = 1; i < points.length; i++) {
    const { x, y } = points[i - 1];
    reached.push(reached[i - 1] + Math.hypot(points[i].x - x, points[i].y - y));
  }
  const length = reached[reached.length - 1];

  const at = (distance: number) => {
    const goal = clamp(distance, 0, length);
    const next = Math.max(
      1,
      reached.findIndex((sofar) => sofar >= goal),
    );
    const start = reached[next - 1];
    return mix(
      points[next - 1],
      points[next],
      (goal - start) / (reached[next] - start),
    );
  };

  return { length, at };
};

const wobbleAt = (distance: number) =>
  1.3 * Math.sin(distance * 0.038) + 0.55 * Math.sin(distance * 0.087);

export const ribbonStripes = (side: Side, reach: number) => {
  const { length, at } = walkAlong(curvesOf(side, reach));
  const count = Math.round(length / STRIPE);

  const pointAcross = (distance: number, across: number) => {
    const { x, y } = at(distance);
    const before = at(distance - 0.65);
    const after = at(distance + 0.65);
    const dx = after.x - before.x;
    const dy = after.y - before.y;
    const fromTip = side === "left" ? distance / length : 1 - distance / length;
    const taper = Math.sin((Math.min(1, fromTip * 2.35) * Math.PI) / 2);
    const wobble = Math.sin(fromTip * Math.PI) * wobbleAt(distance);
    const offset =
      ((across * HALF_WIDTH + wobble) * taper) / (Math.hypot(dx, dy) || 1);
    return `${(x - dy * offset).toFixed(2)} ${(y + dx * offset).toFixed(2)}`;
  };

  const cornerOf = (index: number, across: 1 | -1, corner: number) => {
    const turn = index + corner;
    const along = turn / count;
    const loose = Math.sin(along * Math.PI);
    const jitter =
      loose * (1.74 * Math.sin(2.37 * turn) + 0.9 * Math.sin(0.81 * turn));
    const slant =
      across * SLANT * (0.29 + 0.052 * loose * Math.sin(1.77 * turn));
    const distance = along * length + jitter + slant + (corner - 0.5) * 0.48;
    const swell = 1 + loose * 0.068 * Math.sin(distance * 0.061 + across);
    return pointAcross(distance, across * swell);
  };

  const stripes = Array.from({ length: count }, (_, index) => {
    const outline = [
      ...CORNERS.map((corner) => cornerOf(index, 1, corner)),
      ...CORNERS.toReversed().map((corner) => cornerOf(index, -1, corner)),
    ];
    return `M${outline.join("L")}Z`;
  });

  return {
    red: stripes.filter((_, index) => index % 2 === 0).join(""),
    white: stripes.filter((_, index) => index % 2 === 1).join(""),
  };
};
