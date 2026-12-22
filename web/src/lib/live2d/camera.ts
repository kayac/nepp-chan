export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Camera {
  zoom: number;
  panX: number;
  panY: number;
}

// rig/renderer.js の render() が絵を置くときの基準。写し直しでずれたら camera.test.ts が落ちる
const RENDERER_FIT = {
  width: 940,
  height: 1040,
  margin: 0.94,
  originX: 465,
  originY: 515,
};

interface Placement {
  size: Size;
  /** 1024 四方の絵の座標 */
  model: Point;
  /** キャンバス上の位置（px） */
  screen: Point;
  /** 絵の 1 単位あたりの px */
  scale: number;
}

/** 絵の点 model が、キャンバスの screen に scale の大きさで出る camera を求める */
export const cameraToPlace = ({
  size,
  model,
  screen,
  scale,
}: Placement): Camera => {
  const baseScale =
    Math.min(
      size.width / RENDERER_FIT.width,
      size.height / RENDERER_FIT.height,
    ) * RENDERER_FIT.margin;
  return {
    zoom: scale / baseScale,
    panX: screen.x - size.width / 2 - (model.x - RENDERER_FIT.originX) * scale,
    panY: screen.y - size.height / 2 - (model.y - RENDERER_FIT.originY) * scale,
  };
};
