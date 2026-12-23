import { PIVOTS } from "./rig-config.js";

// 顎の輪郭の線の中心（face_base.webp の座標）。真ん中は、絵には線が無く、首の帯だけがある
const JAW = [
  [256, 370],
  [266, 384],
  [276, 393],
  [286, 400],
  [296, 406],
  [306, 410],
  [316, 414],
  [326, 417.5],
  [336, 420.5],
  [346, 423.5],
  [356, 425.5],
  [368, 427],
  [380, 428],
  [392, 428.3],
  [404, 428],
  [416, 427.2],
  [428, 426],
  [440, 424.5],
  [448, 423],
  [456, 421.5],
  [464, 419.5],
  [472, 417.5],
  [480, 414.5],
  [488, 411.5],
  [496, 408],
  [504, 404],
  [512, 399],
  [520, 394],
  [528, 387.5],
  [536, 380],
  [544, 373],
];
const GAP = { from: 342, to: 468, bottom: 446 };
const GAP_JAW = JAW.filter(([x]) => x >= GAP.from && x <= GAP.to);
const CHIN = { x: 404, y: 428 };

// 両端は、絵に残る先細りの線に重なる。太さをそろえて段差を出さない
const LINE = { color: "#48382f", width: 4.8, tip: 2.2, taper: 0.22 };
const SCARF_SHADE = "rgba(22, 84, 96, 0.42)";
const NECK_SHADE = { color: "221, 207, 198", full: 432, none: 462 };
const SHADE_DEPTH = { rest: 7, perDrop: 0.22, max: 17 };
const FOLLOW = { down: 0.45, up: 0.3, tilt: 0.5 };

// at は切り詰めた絵の左上。描く座標は全面のまま
const repaint = ({ image, at }, paint) => {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(image, 0, 0);
  ctx.translate(-at.x, -at.y);
  paint(ctx, image, at);
  return { image: canvas, at };
};

const tint = (part, paint) =>
  repaint(part, (ctx, image, at) => {
    paint(ctx);
    ctx.fillRect(at.x, at.y, image.width, image.height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(image, at.x, at.y);
  });

const flat = (color) => (ctx) => {
  ctx.fillStyle = color;
};

const shadeNeck = (ctx) => {
  const { color, full, none } = NECK_SHADE;
  const fade = ctx.createLinearGradient(0, full, 0, none);
  fade.addColorStop(0, `rgba(${color}, 1)`);
  fade.addColorStop(1, `rgba(${color}, 0)`);
  // 輪郭の線の濃さは残す
  ctx.globalCompositeOperation = "darken";
  ctx.fillStyle = fade;
};

const tracePath = (ctx, points) => {
  ctx.beginPath();
  points.forEach(([x, y], i) => {
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
};

const belowJaw = (offset) => [
  ...GAP_JAW.map(([x, y]) => [x, y + offset]),
  [GAP.to, GAP.bottom],
  [GAP.from, GAP.bottom],
];

// face_base.webp には、顎の下にのぞく首が焼き付いている。分けないと、頭と一緒にマフラーの上へ乗る
export const splitNeckArt = ({ face_base, scarf_collar, neck }) => ({
  face_base: repaint(face_base, (ctx) => {
    ctx.globalCompositeOperation = "destination-out";
    tracePath(ctx, belowJaw(2.5));
    ctx.fill();
  }),
  neck_strip: repaint(face_base, (ctx) => {
    ctx.globalCompositeOperation = "destination-in";
    tracePath(ctx, belowJaw(-2));
    ctx.fill();
  }),
  neck: tint(neck, shadeNeck),
  scarf_line: tint(scarf_collar, flat(LINE.color)),
  scarf_shade: tint(scarf_collar, flat(SCARF_SHADE)),
});

// プラスが下。呼吸による体ごとの上下は含めない
export const chinDrop = (toBody, breathLift) =>
  toBody([CHIN.x, CHIN.y])[1] - CHIN.y - breathLift;

// 垂れは、首巻きが上がったときだけ付ける。付けないと付け根が離れて見える。下がったときは首巻きの下に隠れる
export const scarfFollow = (drop, tiltRad) => {
  const y = drop * (drop > 0 ? FOLLOW.down : FOLLOW.up);
  const rotate = tiltRad * FOLLOW.tilt;
  const rootX = PIVOTS.scarfTail.x - PIVOTS.scarfCollar.x;
  return { y, rotate, tailY: Math.min(0, y + rootX * rotate) };
};

const affineFrom = (src, dst) => {
  const [[x0, y0], [x1, y1], [x2, y2]] = src;
  const det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
  const solve = (k) => {
    const d1 = dst[1][k] - dst[0][k];
    const d2 = dst[2][k] - dst[0][k];
    const a = (d1 * (y2 - y0) - d2 * (y1 - y0)) / det;
    const c = (d2 * (x1 - x0) - d1 * (x2 - x0)) / det;
    return [a, c, dst[0][k] - a * x0 - c * y0];
  };
  const [a, c, e] = solve(0);
  const [b, d, f] = solve(1);
  return [a, b, c, d, e, f];
};

const STRIP_ANCHORS = [
  [350, 424.5],
  [460, 420.5],
  [CHIN.x, 400],
];

export const drawNeckStrip = (ctx, img, toBody) => {
  ctx.save();
  ctx.transform(...affineFrom(STRIP_ANCHORS, STRIP_ANCHORS.map(toBody)));
  ctx.drawImage(img, 0, 0);
  ctx.restore();
};

const drawInside = (ctx, shape, draw) => {
  ctx.save();
  tracePath(ctx, shape);
  ctx.clip();
  draw();
  ctx.restore();
};

export const shadeShape = (toBody, drop) => {
  const depth = Math.min(
    SHADE_DEPTH.max,
    SHADE_DEPTH.rest + Math.max(0, drop) * SHADE_DEPTH.perDrop,
  );
  const jaw = JAW.map(toBody);
  const lower = jaw.map(([x, y], i) => {
    const t = i / (jaw.length - 1);
    return [x, y + depth * Math.sin(Math.PI * t) ** 0.6];
  });
  return [...jaw, ...lower.reverse()];
};

export const drawScarfShade = (ctx, toBody, drop, drawShade) =>
  drawInside(ctx, shadeShape(toBody, drop), drawShade);

// canvas は線の形では切り抜けないので、線を輪郭の多角形にする
export const lineShape = (points, { width, tip, taper }) => {
  const last = points.length - 1;
  const halfAt = (i) => {
    const fromEnd = Math.min(i, last - i) / last;
    return (tip + (width - tip) * Math.min(1, fromEnd / taper)) / 2;
  };
  const side = (sign) =>
    points.map(([x, y], i) => {
      const [ax, ay] = points[Math.max(0, i - 1)];
      const [bx, by] = points[Math.min(last, i + 1)];
      const length = Math.hypot(bx - ax, by - ay) || 1;
      const half = sign * halfAt(i);
      return [x - ((by - ay) / length) * half, y + ((bx - ax) / length) * half];
    });
  return [...side(1), ...side(-1).reverse()];
};

// 元の絵の顎は、真ん中の線が開いて首につながる。離れているときは開いたままにし、マフラーに重なった所だけ線を足す
export const drawJawLine = (ctx, toBody, drawLine) =>
  drawInside(ctx, lineShape(GAP_JAW.map(toBody), LINE), drawLine);
