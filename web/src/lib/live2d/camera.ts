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

const FIT = {
  width: 940,
  height: 1040,
  margin: 0.94,
  originX: 465,
  originY: 515,
};

const fitScale = ({ width, height }: Size) =>
  Math.min(width / FIT.width, height / FIT.height) * FIT.margin;

/** 絵の点 p は、画面の x + p.x * scale, y + p.y * scale に出る */
export const frameOf = (size: Size, { zoom, panX, panY }: Camera) => {
  const scale = fitScale(size) * zoom;
  return {
    scale,
    x: size.width / 2 + panX - FIT.originX * scale,
    y: size.height / 2 + panY - FIT.originY * scale,
  };
};

interface Placement {
  size: Size;
  /** 1024 四方の絵の座標 */
  model: Point;
  screen: Point;
  scale: number;
}

export const cameraToPlace = ({
  size,
  model,
  screen,
  scale,
}: Placement): Camera => ({
  zoom: scale / fitScale(size),
  panX: screen.x - size.width / 2 - (model.x - FIT.originX) * scale,
  panY: screen.y - size.height / 2 - (model.y - FIT.originY) * scale,
});
