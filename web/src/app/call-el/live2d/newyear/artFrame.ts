export const ART = { width: 941, height: 1200 };
const WINDOW = { x: 15.62, y: 224.97, side: 908.63 };

const percent = (value: number) => `${(value * 100).toFixed(3)}%`;

export const ART_VIEW_BOX = `0 0 ${ART.width} ${ART.height}`;

export const ART_STYLE = {
  left: percent(-WINDOW.x / WINDOW.side),
  top: percent(-WINDOW.y / WINDOW.side),
  width: percent(ART.width / WINDOW.side),
};

export const frontArtClipPath = (overflowUntil: number, rim: number) => {
  const from = WINDOW.y + ((1 + overflowUntil * rim) / 2) * WINDOW.side;
  return `inset(${percent(from / ART.height)} 0 0 0)`;
};

type Span = Pick<DOMRectReadOnly, "left" | "right">;

export interface Reach {
  left: number;
  right: number;
}

export const reachOf = (frame: Span, page: Span) => {
  const unit = (frame.right - frame.left) / WINDOW.side;
  if (unit <= 0) return { left: 0, right: 0 };
  const artLeft = frame.left - WINDOW.x * unit;
  const artRight = artLeft + ART.width * unit;
  return {
    left: Math.max(0, (artLeft - page.left) / unit),
    right: Math.max(0, (page.right - artRight) / unit),
  };
};
