import type { Point } from "../camera";
import type { Painter } from "./painter";

interface Placement {
  x?: number;
  y?: number;
  rotate?: number;
  scaleX?: number;
  scaleY?: number;
}

export const place = (
  painter: Painter,
  pivot: Point,
  { x = 0, y = 0, rotate = 0, scaleX = 1, scaleY = 1 }: Placement,
) => {
  painter.translate(pivot.x + x, pivot.y + y);
  painter.rotate(rotate);
  painter.scale(scaleX, scaleY);
  painter.translate(-pivot.x, -pivot.y);
};

export const around = (
  painter: Painter,
  pivot: Point,
  placement: Placement,
  draw: () => void,
) => {
  painter.save();
  place(painter, pivot, placement);
  draw();
  painter.restore();
};
