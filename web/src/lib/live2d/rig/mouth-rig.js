// Live2D-style mouth: one upper lip line, one lower lip line, the mouth interior clipped between them, and a fang.
// Vowels are shapes of the same parts (how far the lower lip drops, how wide the mouth gets), blended by the
// vowel weights, so moving between vowels morphs one mouth instead of cross-fading two pictures.
export const MOUTH_ANCHOR = { x: 370.5, y: 364 };
const LIP_LINE = 4;

// drop: lower lip height as a share of its drawn (widest-open) height. width: horizontal scale of the lips.
const VOWEL_SHAPES = {
  a: { drop: 1, width: 1, fang: 1 },
  i: { drop: 0.34, width: 1.12, fang: 0.6 },
  u: { drop: 0.55, width: 0.66, fang: 0 },
  e: { drop: 0.6, width: 1.06, fang: 0.8 },
  o: { drop: 0.7, width: 0.66, fang: 0.2 },
};

export function mouthShape(openW, weights) {
  let sum = 0;
  let drop = 0;
  let width = 0;
  let fang = 0;
  for (const [key, shape] of Object.entries(VOWEL_SHAPES)) {
    const w = weights[key] || 0;
    sum += w;
    drop += w * shape.drop;
    width += w * shape.width;
    fang += w * shape.fang;
  }
  if (sum < 0.01) {
    drop = VOWEL_SHAPES.a.drop;
    width = VOWEL_SHAPES.a.width;
    fang = VOWEL_SHAPES.a.fang;
  } else {
    drop /= sum;
    width /= sum;
    fang /= sum;
  }
  // A lower lip lying on the upper one reads as a doubled line, so a parting mouth starts as a small slit.
  const openness = Math.min(1, openW / 0.85);
  // Near closed the lips keep the closed mouth's width, so the closed line hands over without a jump.
  const widen = Math.min(1, openW * 3);
  return {
    drop: Math.max(0.13, drop * openness),
    width: 1 + (width - 1) * widen,
    fang: fang * Math.min(1, Math.max(0, (drop * openness - 0.25) / 0.15)),
  };
}

// Per-column lip lines read from the part images once: the upper line's middle and the lower line's bottom edge.
export function lipProfiles(upperImg, lowerImg) {
  const read = (img) => {
    const c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cx = c.getContext("2d", { willReadFrequently: true });
    cx.drawImage(img, 0, 0);
    return cx.getImageData(0, 0, c.width, c.height);
  };
  const u = read(upperImg);
  const l = read(lowerImg);
  const cols = [];
  for (let x = 0; x < u.width; x++) {
    let uSum = 0;
    let uN = 0;
    let lMax = -1;
    for (let y = 300; y < 460; y++) {
      if (u.data[(y * u.width + x) * 4 + 3] > 80) {
        uSum += y;
        uN++;
      }
      if (l.data[(y * l.width + x) * 4 + 3] > 80) lMax = y;
    }
    if (uN > 0 && lMax >= 0) cols.push([x, uSum / uN, lMax]);
  }
  return cols;
}

export { LIP_LINE };
