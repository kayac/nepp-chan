import { createMotionOutput, MOTION_BY_ID } from "./rig/motions";

/** rig の動きには無い、描画に渡す値。0 なら元の絵のまま */
const createFace = () => ({
  /** 0 = いつもの口角の上がった口、0.5 = まっすぐ、1 = 口角の下がった口 */
  mouthFrown: 0,
  /** mouthFrown と一緒に使う。大きいほど小さくすぼまる */
  mouthNarrow: 0,
  /** mouthFrown と一緒に使う。への字をゆるめ、1 で口角がわずかに上がる */
  mouthSoft: 0,
  /** mouthFrown と一緒に使う。くちびるが波打ってふるえる */
  mouthTremble: 0,
  /** 眉の傾きの足しぶん（ラジアン）。プラスで八の字、マイナスで逆八の字 */
  browTilt: 0,
  /** 目を伏せる。1 で、まぶたの線が下向きの弧になり、黒目の下半分がのぞく */
  castDown: 0,
  /** まぶたの下がり。1 で下まで */
  lid: 0,
  /** まぶたの傾き（ラジアン）。プラスでたれ目、マイナスでつり目 */
  lidTilt: 0,
  wetEyes: 0,
  /** 目じりにたまった涙の粒の濃さ */
  tears: 0,
  /** ほおを落ちる涙の進み（0〜1） */
  tearFall: 0,
  /** ため息の濃さ */
  sigh: 0,
  /** ため息の進み（0〜1）。口から出て、広がって消える */
  sighRise: 0,
  sweat: 0,
  /** 耳の倒れ（ラジアン） */
  earDroop: 0,
  /** 頭がマフラーに沈む深さ（絵の座標） */
  headSink: 0,
});

export const createFeelingOutput = () => ({
  ...createMotionOutput(),
  ...createFace(),
  irisGrow: 0,
});

export type FeelingOutput = ReturnType<typeof createFeelingOutput>;

const FACE_KEYS = Object.keys(createFace()) as (keyof ReturnType<
  typeof createFace
>)[];

export const faceOf = (output: FeelingOutput) => {
  const face = createFace();
  for (const key of FACE_KEYS) face[key] = output[key];
  return face;
};

interface Feeling {
  /** 秒。null は止めるまで続く */
  duration: number | null;
  evaluate: (t: number, o: FeelingOutput) => void;
}

export const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};
const bump = (t: number, center: number, width: number) =>
  Math.exp(-(((t - center) / width) ** 2));
const closeEyes = (o: FeelingOutput, amount: number) => {
  o.eyeCloseL = amount;
  o.eyeCloseR = amount;
};

// 黒目だけ下げると半目でにらむ顔になる。まぶたの線ごと伏せ、looking のぶんだけ相手を見る
const lowerEyes = (o: FeelingOutput, amount: number, looking = 0) => {
  o.castDown = amount * (1 - looking);
  // 頭を下げたまま正面を見ると上目づかいになるので、見るときも少し下に残す
  o.gazeY = -amount * (1 - 0.6 * looking);
  o.lid = 0.3 * amount;
  o.lidTilt = 0.32 * amount;
};

// 伏し目から伏し目へ移るあいだに一度目が開かないよう、前の動きが抜ける 0.4 秒より先に伏せる
const LOWER_SECONDS = 0.35;
const BOW_CYCLE = 4.2;
const TEAR_CYCLE = 3.4;
const GLANCE_CYCLE = 4;
const SIGH_CYCLE = 3.8;
const WINK_CYCLE = 1.6;

export const FEELINGS = {
  serene: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.5);
      const nod = bump(t % 4.8, 2.4, 0.5);
      o.headY = (-7 - 4 * nod) * e;
      o.headZ = (-4 + Math.sin(t * 0.9) * 1.2) * e;
      o.gazeY = -0.85 * e;
      o.lid = 0.2 * e;
      o.lidTilt = 0.12 * e;
      o.browAdd = 0.3 * e;
      o.browTilt = 0.16 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.45 * e;
      o.mouthSoft = 0.85 * e;
    },
  },
  merry: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.3);
      const inCycle = t % WINK_CYCLE;
      const wink =
        smooth((inCycle - 0.3) / 0.15) *
        smooth((WINK_CYCLE - 0.1 - inCycle) / 0.15);
      const side = Math.floor(t / WINK_CYCLE) % 2 ? -1 : 1;
      const bounce = Math.abs(Math.sin((t * Math.PI) / (WINK_CYCLE / 2)));
      if (side > 0) o.eyeCloseL = wink;
      else o.eyeCloseR = wink;
      o.smileEye = wink;
      o.headZ = -9 * side * wink * e;
      o.headX = 5 * side * wink * e;
      o.headY = 4 * e;
      o.hopY = -16 * bounce * e;
      o.squash = 0.02 * bounce * e;
      o.armRaiseLAdd = (side > 0 ? 0.2 : 1) * wink;
      o.armRaiseRAdd = (side > 0 ? 1 : 0.2) * wink;
      o.browAdd = 0.4 * e;
      o.cheekAdd = 0.3 * e;
      o.mouthOpen = 0.4 * e;
      o.tailWagAdd = Math.sin(t * 8) * 0.5 * e;
    },
  },
  sorrow: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      const inCycle = t % TEAR_CYCLE;
      const glance = bump(t % GLANCE_CYCLE, 3.2, 0.3);
      o.headY = (-20 + Math.sin(t * 1.1) * 1.5 + 5 * glance) * e;
      o.headZ = (4 + Math.sin(t * 13) * 0.35) * e;
      o.hopY = 8 * e;
      lowerEyes(o, smooth(t / LOWER_SECONDS), glance);
      o.wetEyes = e;
      o.tears = e;
      o.tearFall = Math.max(0, (inCycle - 2) / (TEAR_CYCLE - 2));
      o.irisGrow = 0.08 * e;
      o.browAdd = 0.8 * e;
      o.browTilt = 0.3 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.2 * e;
      o.mouthTremble = e;
      o.cheekAdd = 0.1 * e;
      o.earDroop = 0.3 * e;
      o.tailWagAdd = -0.3 * e;
    },
  },
  shrink: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / LOWER_SECONDS);
      const flinch = bump(t, 0.25, 0.12);
      const glance = bump(t % GLANCE_CYCLE, 2.9, 0.22);
      o.headY = (-25 - 4 * flinch + 4 * glance) * e;
      o.headZ = (-3 + Math.sin(t * 15) * 0.3) * e;
      o.headSink = (46 + 8 * flinch) * e;
      o.hopY = 14 * e;
      o.squash = (-0.09 - 0.03 * flinch) * e;
      lowerEyes(o, e, glance);
      o.wetEyes = 0.4 * e;
      o.browAdd = 0.6 * e;
      o.browTilt = 0.3 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.6 * e;
      o.mouthTremble = 0.7 * e;
      o.cheekAdd = -0.35 * e;
      o.earDroop = 0.45 * e;
      o.armRaiseAdd = -0.2 * e;
      o.tailWagAdd = -0.5 * e;
    },
  },
  soothe: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      const nod = bump(t % 2.6, 2.1, 0.4);
      o.headX = -2 * e;
      o.headY = (-17 - 8 * nod) * e;
      o.headZ = 6 * e;
      o.bodyX = -0.2 * e;
      o.bodyZ = -0.15 * e;
      o.castDown = nod * e;
      // あごを引いたぶん、黒目を下げてやっと正面を見て見える
      o.gazeY = -e;
      o.lid = (0.15 + 0.15 * nod) * e;
      o.lidTilt = (0.2 + 0.12 * nod) * e;
      o.browAdd = 0.9 * e;
      o.browTilt = 0.38 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.6 * e;
      o.mouthSoft = 0.5 * e;
      o.cheekAdd = -0.2 * e;
      o.earDroop = 0.3 * e;
    },
  },
  letdown: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.8);
      const breath = ((t % SIGH_CYCLE) - 0.7) / 1.7;
      const out = breath > 0 && breath < 1 ? Math.sin(breath * Math.PI) : 0;
      o.headX = -5 * e;
      o.headY = (-23 - 4 * out) * e;
      o.headZ = 10 * e;
      o.headSink = (10 + 8 * out) * e;
      o.hopY = (6 + 8 * out) * e;
      o.squash = (-0.02 - 0.05 * out) * e;
      o.gazeX = -0.15 * e;
      lowerEyes(o, smooth(t / LOWER_SECONDS));
      o.browAdd = 0.8 * e;
      o.browTilt = 0.36 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.45 * e;
      o.mouthSoft = 0.3 * e;
      o.sigh = e;
      o.sighRise = out ? breath : 0;
      o.cheekAdd = -0.35 * e;
      o.earDroop = 0.42 * e;
      o.armRaiseAdd = -0.2 * e;
      o.tailWagAdd = -0.4 * e;
    },
  },
  sorry: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.35);
      const inCycle = t % BOW_CYCLE;
      const bow =
        smooth((inCycle - 0.1) / 0.35) * smooth((2.8 - inCycle) / 0.4);
      const glance = bump(inCycle, 3.5, 0.22);
      o.headY = (-17 - 11 * bow + 4 * glance) * e;
      o.headZ = -2 * e;
      o.headSink = 12 * bow * e;
      o.hopY = (4 + 12 * bow) * e;
      o.squash = (-0.02 - 0.04 * bow) * e;
      lowerEyes(o, e, glance);
      closeEyes(o, bow * e);
      o.browAdd = 0.8 * e;
      o.browTilt = 0.42 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.6 * e;
      o.mouthSoft = 0.35 * e;
      o.mouthTremble = 0.35 * e;
      o.cheekAdd = -0.1 * e;
      o.earDroop = 0.2 * e;
      o.armRaiseAdd = -0.2 * e;
      o.tailWagAdd = -0.3 * e;
    },
  },
  rally: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.3);
      const pump = Math.max(0, Math.sin(t * 7));
      o.headY = (3 + 3 * pump) * e;
      o.hopY = -10 * pump * e;
      o.squash = 0.02 * pump * e;
      o.armRaiseAdd = 0.75 * e;
      o.elbowL = (0.5 + 0.3 * pump) * e;
      o.elbowR = (0.5 + 0.3 * pump) * e;
      o.lidTilt = -0.16 * e;
      o.browAdd = -0.75 * e;
      o.browTilt = -0.12 * e;
      o.cheekAdd = 0.25 * e;
      o.mouthOpen = 0.4 * e;
      o.tailWagAdd = Math.sin(t * 8) * 0.4 * e;
    },
  },
  bothered: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.5);
      const sway = Math.sin(t * 1.3);
      o.headZ = (9 + sway * 3) * e;
      o.headX = (-5 + sway * 2) * e;
      o.headY = -5 * e;
      o.gazeX = -0.65 * e;
      o.gazeY = -0.35 * e;
      o.bodyX = sway * 0.06 * e;
      o.lid = 0.1 * e;
      o.lidTilt = 0.26 * e;
      o.browAdd = 0.8 * e;
      o.browTilt = 0.22 * e;
      o.sweat = e;
      o.mouthFrown = 0.8 * e;
      o.mouthNarrow = 0.4 * e;
      o.mouthSoft = 0.3 * e;
      o.armRaiseAdd = 0.25 * e;
    },
  },
  grave: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.35);
      const nod = bump(t % 2.6, 0.6, 0.18);
      o.headY = (-9 - 6 * nod) * e;
      o.squash = -0.01 * nod * e;
      o.lid = 0.16 * e;
      o.lidTilt = -0.1 * e;
      o.irisGrow = -0.12 * e;
      o.browAdd = -e;
      o.browTilt = -0.1 * e;
      o.mouthFrown = 0.9 * e;
      o.mouthNarrow = 0.3 * e;
      o.mouthSoft = 0.55 * e;
      o.cheekAdd = -0.45 * e;
    },
  },
  sulk: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.35);
      const huff = bump(t % 2.4, 0.5, 0.16);
      o.headX = -15 * e;
      o.headY = (3 + 4 * huff) * e;
      o.headZ = 7 * e;
      o.gazeX = -0.6 * e;
      o.gazeY = 0.15 * e;
      o.hopY = -5 * huff * e;
      o.squash = 0.03 * huff * e;
      o.lid = 0.2 * e;
      o.lidTilt = -0.32 * e;
      o.browAdd = -e;
      o.browTilt = -0.3 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.55 * e;
      o.cheekAdd = 0.5 * e;
      o.armRaiseAdd = 0.1 * e;
    },
  },
  startle: {
    duration: 2.2,
    evaluate(t, o) {
      const jump = bump(t, 0.3, 0.14);
      const hold = smooth(t / 0.12) * smooth((2.2 - t) / 0.4);
      o.hopY = -40 * jump;
      o.squash = 0.06 * jump;
      o.armRaiseAdd = hold;
      o.headY = 8 * hold;
      closeEyes(o, -0.2 * hold);
      o.irisGrow = -0.28 * hold;
      o.browAdd = 0.95 * hold;
      o.browTilt = -0.24 * hold;
      o.mouthOpen = 0.8 * hold;
      o.mouthFrown = 0.85 * hold;
      o.mouthNarrow = 0.9 * hold;
      o.cheekAdd = -0.25 * hold;
      o.tailWagAdd = 0.7 * jump;
    },
  },
  ponder: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      o.headZ = (-9 + Math.sin(t * 1.1) * 1.5) * e;
      o.headX = 5 * e;
      o.headY = 6 * e;
      o.gazeX = 0.6 * e;
      o.gazeY = 0.8 * e;
      o.lid = 0.12 * e;
      o.browAdd = 0.45 * e;
      o.mouthFrown = 0.75 * e;
      o.mouthNarrow = 0.7 * e;
      o.mouthSoft = 0.25 * e;
      o.tailWagAdd = Math.sin(t * 1.6) * 0.2;
    },
  },
  bashful: {
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.5);
      const sway = Math.sin(t * 2.6);
      o.bodyX = sway * 0.1 * e;
      o.bodyZ = sway * 0.12 * e;
      o.headZ = (-9 + sway * 3) * e;
      o.headY = -8 * e;
      o.headX = -6 * e;
      o.gazeX = -0.65 * e;
      o.gazeY = -0.45 * e;
      o.lid = 0.3 * e;
      o.lidTilt = 0.1 * e;
      o.browAdd = 0.5 * e;
      o.browTilt = 0.12 * e;
      o.mouthFrown = e;
      o.mouthNarrow = 0.7 * e;
      o.mouthSoft = e;
      o.cheekAdd = 0.45 * e;
      o.armRaiseAdd = 0.4 * e;
    },
  },
} as const satisfies Record<string, Feeling>;

const FEELING_BY_ID = new Map<string, Feeling>(Object.entries(FEELINGS));

export const findMotion = (motionId: string | null): Feeling | undefined =>
  motionId
    ? (FEELING_BY_ID.get(motionId) ?? MOTION_BY_ID.get(motionId))
    : undefined;

export const feelingAt = (motionId: string | null, time: number) => {
  const output = createFeelingOutput();
  const motion = findMotion(motionId);
  motion?.evaluate(Math.min(time, motion.duration ?? time), output);
  return output;
};

export const motionDuration = (motionId: string) =>
  findMotion(motionId)?.duration;
