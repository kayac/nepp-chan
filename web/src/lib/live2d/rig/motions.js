// Motion library for Nepp-chan. DOM-free so it can move to the web app as-is.
// duration: seconds for a one-shot motion, null for a loop.
// Above an arm raise of 0.58 the jointed arm replaces the resting arm and below 0.5 the resting arm comes back
// (expression lift included); between the two, whichever arm is showing stays.
// elbow / wrist bend the jointed arm in radians, positive = toward the head. armWave turns the whole arm at the shoulder.

export const MOTION_CATEGORIES = [
  { id: "greet", label: "あいさつ" },
  { id: "listen", label: "相づち・聞く" },
  { id: "think", label: "考える" },
  { id: "joy", label: "喜ぶ" },
  { id: "surprise", label: "驚く" },
  { id: "sorry", label: "謝る・困る" },
  { id: "guide", label: "案内する・説明する" },
  { id: "shy", label: "照れる" },
  { id: "cheer", label: "応援する" },
  { id: "idle", label: "待機・その他" },
];

export function createMotionOutput() {
  return {
    headX: 0,
    headY: 0,
    headZ: 0,
    gazeX: 0,
    gazeY: 0,
    mouthOpen: 0,
    bodyX: 0,
    bodyZ: 0,
    hopY: 0,
    squash: 0,
    windAdd: 0,
    armRaiseAdd: 0,
    armRaiseLAdd: 0,
    armRaiseRAdd: 0,
    armWaveL: 0,
    armWaveR: 0,
    elbowL: 0,
    elbowR: 0,
    wristL: 0,
    wristR: 0,
    tailWagAdd: 0,
    eyeCloseL: 0,
    eyeCloseR: 0,
    smileEye: 0,
    browAdd: 0,
    browVisible: 0,
    cheekAdd: 0,
    poutMouth: 0,
  };
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const env = (t, d, attack = 0.3, release = 0.4) =>
  smooth(t / attack) * smooth((d - t) / release);
const bump = (t, center, width) => Math.exp(-(((t - center) / width) ** 2));
const closeEyes = (o, amount) => {
  o.eyeCloseL = amount;
  o.eyeCloseR = amount;
};

function hopArc(o, p, height, armLift) {
  if (p < 0.22) {
    const u = Math.sin((p / 0.22) * Math.PI);
    o.squash = -0.095 * u;
    o.hopY = 12 * u;
    o.headY = -7 * u;
    o.armRaiseAdd = -0.1 * u;
  } else if (p < 0.68) {
    const u = (p - 0.22) / 0.46;
    const arc = Math.sin(u * Math.PI);
    o.hopY = -height * arc;
    o.squash = 0.075 * Math.sin(u * Math.PI);
    o.headY = 8 * arc;
    o.armRaiseAdd = armLift * arc;
    o.tailWagAdd = 0.55 * Math.sin(u * Math.PI * 2);
    o.mouthOpen = 0.45 * arc;
  } else {
    const u = (p - 0.68) / 0.32;
    const land = Math.sin(u * Math.PI) * (1 - u * 0.45);
    o.squash = -0.07 * land;
    o.hopY = 8 * land;
    o.headY = -5 * land;
    o.armRaiseAdd = 0.18 * (1 - u);
  }
}

function bowPose(o, e) {
  o.headY = -24 * e;
  o.headZ = 2 * e;
  o.hopY = 10 * e;
  o.squash = -0.06 * e;
  o.armRaiseAdd = -0.12 * e;
  o.gazeY = -0.4 * e;
}

export const MOTION_LIBRARY = [
  // あいさつ
  {
    id: "wave_hello",
    label: "手を振る",
    icon: "👋",
    category: "greet",
    scene: "通話の始めに「こんにちは」と言いながら",
    duration: 2.8,
    evaluate(t, o) {
      const e = env(t, 2.8, 0.35, 0.45);
      o.armRaiseRAdd = 1.0 * e;
      o.armWaveR = Math.sin(t * 9) * 0.03 * e;
      o.elbowR = (-0.2 + Math.sin(t * 9) * 0.35) * e;
      o.wristR = Math.sin(t * 9 - 0.7) * 0.3 * e;
      o.headZ = -6 * e + Math.sin(t * 4.5) * 2 * e;
      o.headX = 4 * e;
      o.mouthOpen = 0.25 * e;
      o.cheekAdd = 0.15 * e;
      o.tailWagAdd = Math.sin(t * 6) * 0.35 * e;
    },
  },
  {
    id: "bow",
    label: "お辞儀",
    icon: "🙇",
    category: "greet",
    scene: "ていねいなあいさつ、お礼のあと",
    duration: 2.4,
    approx: "体を前に倒す絵がないので、頭を下げて沈むことで見せている",
    evaluate(t, o) {
      const e = bump(t, 1.1, 0.55);
      bowPose(o, e);
      closeEyes(o, 0.85 * e);
    },
  },
  {
    id: "greet_hop",
    label: "元気なあいさつ",
    icon: "🙌",
    category: "greet",
    scene: "「ねっぷちゃんだよー！」の名乗り",
    duration: 1.6,
    evaluate(t, o) {
      hopArc(o, Math.min(1, t / 1.25), 60, 1.0);
      o.smileEye = 0.9 * bump(t, 0.7, 0.4);
      closeEyes(o, o.smileEye);
      o.cheekAdd = 0.2;
    },
  },
  {
    id: "wave_bye",
    label: "またね",
    icon: "🤚",
    category: "greet",
    scene: "通話の終わり、「またね」「ばいばい」",
    duration: 3.2,
    evaluate(t, o) {
      const e = env(t, 3.2, 0.5, 0.6);
      o.armRaiseLAdd = 1.0 * e;
      o.armWaveL = Math.sin(t * 5) * 0.03 * e;
      o.elbowL = (-0.2 + Math.sin(t * 5) * 0.3) * e;
      o.wristL = Math.sin(t * 5 - 0.7) * 0.25 * e;
      o.headZ = 8 * e;
      o.headX = -5 * e;
      o.gazeX = -0.2 * e;
      o.smileEye = 0.8 * e;
      closeEyes(o, 0.8 * e);
      o.cheekAdd = 0.15 * e;
    },
  },
  // 相づち・聞く
  {
    id: "nod",
    label: "うなずき（くり返し）",
    icon: "🙂",
    category: "listen",
    scene: "相手が話している間ずっと",
    duration: null,
    evaluate(t, o) {
      const cycle = (t % 2.2) / 2.2;
      const nod1 = Math.exp(-(((cycle - 0.22) / 0.11) ** 2));
      const nod2 = 0.72 * Math.exp(-(((cycle - 0.5) / 0.11) ** 2));
      const dip = nod1 + nod2;
      o.headY = -17 * dip + Math.sin(t * 2.1) * 1.5;
      o.headZ = Math.sin(t * 1.4) * 2.2;
      o.bodyX = Math.sin(t * 1.4) * 0.05;
      o.squash = -0.025 * dip;
      o.armRaiseAdd = 0.06 * dip;
    },
  },
  {
    id: "nod_small",
    label: "小さくうなずく",
    icon: "😌",
    category: "listen",
    scene: "「うん」「はい」の短い相づち",
    duration: 1.0,
    evaluate(t, o) {
      const dip = bump(t, 0.38, 0.14);
      o.headY = -12 * dip;
      o.squash = -0.015 * dip;
    },
  },
  {
    id: "nod_deep",
    label: "深くうなずく",
    icon: "🤝",
    category: "listen",
    scene: "「なるほど」「わかった！」と納得したとき",
    duration: 1.8,
    evaluate(t, o) {
      const dip = bump(t, 0.7, 0.28);
      o.headY = -22 * dip;
      o.squash = -0.04 * dip;
      o.hopY = 4 * dip;
      closeEyes(o, bump(t, 0.75, 0.22));
      o.browAdd = -0.15 * dip;
    },
  },
  {
    id: "listen_lean",
    label: "耳を傾ける",
    icon: "👂",
    category: "listen",
    scene: "相手の質問を聞いているとき",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      o.headZ = 11 * e + Math.sin(t * 1.3) * 1.5;
      o.headX = -6 * e;
      o.gazeX = -0.3 * e;
      o.bodyZ = 0.1 * e;
      o.browAdd = 0.2 * e;
      o.headY = -Math.max(0, Math.sin(t * 2.4)) * 3;
    },
  },
  {
    id: "hmm_hmm",
    label: "ふむふむ",
    icon: "📝",
    category: "listen",
    scene: "説明を聞いて理解しているとき",
    duration: null,
    evaluate(t, o) {
      const cycle = (t % 1.4) / 1.4;
      const dip = bump(cycle, 0.2, 0.07) + bump(cycle, 0.42, 0.07);
      o.headY = -8 * dip;
      o.headZ = 4;
      o.gazeY = -0.15;
      closeEyes(o, 0.2);
    },
  },
  // 考える
  {
    id: "tilt",
    label: "首かしげ",
    icon: "🤔",
    category: "think",
    scene: "「どういうことかな？」と聞き返すとき",
    duration: null,
    evaluate(t, o) {
      const wave = Math.sin(t * 1.65);
      const hold = Math.tanh(wave * 1.9);
      o.headZ = hold * 10;
      o.headX = -hold * 4.5;
      o.headY = Math.abs(hold) * 3.5;
      o.gazeX = hold * 0.35;
      o.gazeY = 0.08 * Math.sin(t * 3.3);
      o.bodyX = hold * 0.14;
      o.bodyZ = hold * 0.12;
      o.tailWagAdd = hold * 0.28;
    },
  },
  {
    id: "think_up",
    label: "考える（上を見る）",
    icon: "💭",
    category: "think",
    scene: "答えを探している間、調べものの待ち時間",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.7);
      o.gazeX = 0.55 * e;
      o.gazeY = 0.7 * e;
      o.headZ = -9 * e + Math.sin(t * 1.1) * 1.5;
      o.headY = 6 * e;
      o.headX = 5 * e;
      o.browAdd = 0.35 * e;
      o.poutMouth = 0.6 * e;
      o.tailWagAdd = Math.sin(t * 1.6) * 0.2;
    },
  },
  {
    id: "think_hmm",
    label: "うーん（悩む）",
    icon: "😣",
    category: "think",
    scene: "難しい質問、すぐに答えられないとき",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      const sway = Math.sin(t * 1.2);
      o.headZ = sway * 9 * e;
      o.headX = -sway * 4 * e;
      o.headY = -4 * e;
      o.browAdd = 0.65 * e;
      o.browVisible = 0.95 * e;
      closeEyes(o, 0.35 * e);
      o.poutMouth = 0.8 * e;
      o.bodyX = sway * 0.08 * e;
    },
  },
  {
    id: "eureka",
    label: "ひらめいた！",
    icon: "💡",
    category: "think",
    scene: "答えが見つかった、思い出したとき",
    duration: 1.8,
    evaluate(t, o) {
      const pop = bump(t, 0.35, 0.18);
      const hold = env(t, 1.8, 0.25, 0.5);
      o.headY = 9 * hold + 4 * pop;
      o.armRaiseRAdd = 1.0 * hold;
      o.armWaveR = 0.08 * hold;
      o.elbowR = 0.3 * pop * hold;
      o.wristR = 0.2 * hold;
      o.hopY = -18 * pop;
      o.squash = 0.03 * pop;
      o.browAdd = 0.7 * hold;
      o.browVisible = 0.9 * hold;
      o.mouthOpen = 0.6 * hold;
      o.tailWagAdd = 0.5 * pop;
    },
  },
  // 喜ぶ
  {
    id: "hop",
    label: "ぴょん（くり返し）",
    icon: "✨",
    category: "joy",
    scene: "とてもうれしい、楽しい話題のあいだ",
    duration: null,
    evaluate(t, o) {
      const period = 1.25;
      const p = (t % period) / period;
      hopArc(o, p, 92, 0.85);
      if (p >= 0.22 && p < 0.68) o.headZ = Math.sin(t * 2.5) * 5.5;
    },
  },
  {
    id: "joy_bounce",
    label: "うれしい（小さく跳ねる）",
    icon: "😆",
    category: "joy",
    scene: "ほめられた、喜んでもらえたとき",
    duration: null,
    evaluate(t, o) {
      const b = Math.abs(Math.sin(t * 6.2));
      o.hopY = -14 * b;
      o.squash = 0.02 * b - 0.02 * (1 - b);
      o.headZ = Math.sin(t * 3.1) * 5;
      o.smileEye = 1;
      closeEyes(o, 1);
      o.cheekAdd = 0.3;
      o.mouthOpen = 0.4;
      o.armRaiseAdd = 0.2 * b;
      o.tailWagAdd = Math.sin(t * 9) * 0.6;
    },
  },
  {
    id: "banzai",
    label: "ばんざい",
    icon: "🙌",
    category: "joy",
    scene: "「やったー！」「おめでとう！」",
    duration: 2.2,
    evaluate(t, o) {
      const e = env(t, 2.2, 0.3, 0.5);
      o.armRaiseAdd = 1.0 * e;
      o.hopY = -22 * bump(t, 0.5, 0.2) - 16 * bump(t, 1.1, 0.2);
      o.headY = 8 * e;
      o.smileEye = 0.9 * e;
      closeEyes(o, 0.9 * e);
      o.mouthOpen = 0.7 * e;
      o.cheekAdd = 0.25 * e;
      o.tailWagAdd = Math.sin(t * 8) * 0.5 * e;
    },
  },
  {
    id: "giggle",
    label: "えへへ",
    icon: "☺️",
    category: "joy",
    scene: "ちょっと照れながら笑う、冗談に返すとき",
    duration: 2.4,
    evaluate(t, o) {
      const e = env(t, 2.4, 0.3, 0.5);
      o.headZ = (-8 + Math.sin(t * 7) * 3) * e;
      o.headY = -3 * e;
      o.smileEye = 1 * e;
      closeEyes(o, 1 * e);
      o.cheekAdd = 0.4 * e;
      o.mouthOpen = 0.2 * e;
      o.armRaiseAdd = 0.18 * e;
      o.bodyX = Math.sin(t * 7) * 0.04 * e;
    },
  },
  // 驚く
  {
    id: "surprised_jump",
    label: "びっくり（跳び上がる）",
    icon: "😲",
    category: "surprise",
    scene: "思いがけない話を聞いたとき",
    duration: 1.6,
    evaluate(t, o) {
      const jump = bump(t, 0.3, 0.14);
      const hold = env(t, 1.6, 0.12, 0.6);
      o.hopY = -40 * jump;
      o.squash = 0.06 * jump;
      o.armRaiseAdd = 1.0 * hold;
      o.headY = 10 * hold;
      o.browAdd = 0.9 * hold;
      o.browVisible = 0.9 * hold;
      o.mouthOpen = 0.8 * hold;
      o.tailWagAdd = 0.7 * jump;
    },
  },
  {
    id: "surprised_back",
    label: "えっ（のけぞる）",
    icon: "😮",
    category: "surprise",
    scene: "聞き返すほど意外だったとき",
    duration: 1.4,
    evaluate(t, o) {
      const e = env(t, 1.4, 0.12, 0.6);
      o.headY = 14 * e;
      o.headX = -6 * e;
      o.bodyX = -0.12 * e;
      o.hopY = -4 * e;
      o.browAdd = 0.8 * e;
      o.browVisible = 0.85 * e;
      o.mouthOpen = 0.5 * e;
      o.armRaiseAdd = 0.3 * e;
    },
  },
  // 謝る・困る
  {
    id: "apologize",
    label: "ごめんなさい",
    icon: "🙏",
    category: "sorry",
    scene: "答えられない、まちがえたときのおわび",
    duration: 2.8,
    approx: "お辞儀と同じく、頭を下げて沈むことで見せている",
    evaluate(t, o) {
      const e = bump(t, 1.2, 0.65);
      bowPose(o, e);
      closeEyes(o, 0.9 * e);
      o.browAdd = 0.8 * env(t, 2.8, 0.3, 0.6);
      o.browVisible = 0.95 * env(t, 2.8, 0.3, 0.6);
    },
  },
  {
    id: "troubled",
    label: "困った…",
    icon: "😥",
    category: "sorry",
    scene: "わからないこと、できないことを伝えるとき",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      o.headZ = (7 + Math.sin(t * 0.9) * 3) * e;
      o.headY = -6 * e;
      o.gazeY = -0.35 * e;
      o.gazeX = -0.2 * e;
      o.browAdd = 0.85 * e;
      o.browVisible = 1 * e;
      o.armRaiseAdd = 0.15 * e;
    },
  },
  {
    id: "sad",
    label: "しょんぼり",
    icon: "😢",
    category: "sorry",
    scene: "残念な知らせ、相手が困っている話に寄りそうとき",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.8);
      o.headY = -14 * e;
      o.headZ = 3 * e;
      o.squash = -0.03 * e;
      o.hopY = 5 * e;
      o.gazeY = -0.5 * e;
      o.browAdd = 0.75 * e;
      o.browVisible = 0.95 * e;
      o.armRaiseAdd = -0.15 * e;
      o.tailWagAdd = -0.3 * e;
    },
  },
  // 案内する・説明する
  {
    id: "guide_point",
    label: "こちらです（案内）",
    icon: "👉",
    category: "guide",
    scene: "画面のボタンや場所を示すとき",
    duration: 2.6,
    approx: "指さしの手の絵がないので、片手を上げて傾けることで示している",
    evaluate(t, o) {
      const e = env(t, 2.6, 0.4, 0.5);
      o.armRaiseRAdd = 0.85 * e;
      o.armWaveR = 0.35 * e;
      o.elbowR = -0.1 * e;
      o.wristR = -0.25 * e;
      o.headX = 10 * e;
      o.headZ = -5 * e;
      o.gazeX = 0.6 * e;
      o.bodyZ = 0.15 * e;
      o.mouthOpen = 0.2 * e;
    },
  },
  {
    id: "present_both",
    label: "はい、どうぞ",
    icon: "🤲",
    category: "guide",
    scene: "答えや情報を差し出すように伝えるとき",
    duration: 2.2,
    evaluate(t, o) {
      const e = env(t, 2.2, 0.35, 0.5);
      o.armRaiseAdd = 0.3 * e;
      o.headY = -8 * bump(t, 0.8, 0.25);
      o.headZ = -4 * e;
      o.smileEye = 0.9 * e;
      closeEyes(o, e);
      o.mouthOpen = 0.3 * e;
    },
  },
  {
    id: "explain",
    label: "説明する（身ぶり）",
    icon: "🗣️",
    category: "guide",
    scene: "道順や手順など、長めの説明をするとき",
    duration: null,
    evaluate(t, o) {
      const l = Math.max(0, Math.sin(t * 2.2));
      const r = Math.max(0, Math.sin(t * 2.2 + Math.PI));
      o.armRaiseLAdd = 0.3 * l;
      o.armRaiseRAdd = 0.3 * r;
      o.headX = Math.sin(t * 1.1) * 6;
      o.headY = Math.sin(t * 4.4) * 2.5;
      o.headZ = Math.sin(t * 2.2) * 3;
      o.bodyZ = Math.sin(t * 1.1) * 0.08;
    },
  },
  {
    id: "talk",
    label: "おしゃべり",
    icon: "💬",
    category: "guide",
    scene: "ふつうに話しているあいだ（口は声に合わせて動く）",
    duration: null,
    evaluate(t, o) {
      const phraseEnv = Math.max(0, Math.sin(t * 1.35) * 0.55 + 0.65);
      o.mouthOpen = 0;
      o.headY = Math.sin(t * 4.4) * 3.6 * phraseEnv;
      o.headX = Math.sin(t * 2.1) * 5.8;
      o.headZ = Math.sin(t * 2.9 + 0.5) * 4.4;
      o.bodyZ = Math.sin(t * 2.1) * 0.12;
      o.armRaiseAdd = 0.12 * Math.abs(Math.sin(t * 3.2)) * phraseEnv;
      o.tailWagAdd = Math.sin(t * 4.0) * 0.22;
    },
  },
  // 照れる
  {
    id: "shy_fidget",
    label: "もじもじ",
    icon: "😳",
    category: "shy",
    scene: "ほめられて照れたとき",
    duration: null,
    evaluate(t, o) {
      const e = smooth(t / 0.6);
      const sway = Math.sin(t * 2.6);
      o.bodyX = sway * 0.1 * e;
      o.bodyZ = sway * 0.12 * e;
      o.headZ = (-7 + sway * 4) * e;
      o.headY = -5 * e;
      o.gazeX = -0.35 * e;
      o.gazeY = -0.3 * e;
      o.cheekAdd = 0.45 * e;
      o.armRaiseAdd = 0.25 * e;
      o.browAdd = 0.4 * e;
    },
  },
  {
    id: "wink",
    label: "ウインク",
    icon: "😉",
    category: "shy",
    scene: "「ないしょだよ」、おすすめを伝えるとき",
    duration: 1.6,
    evaluate(t, o) {
      const e = env(t, 1.6, 0.2, 0.45);
      o.eyeCloseL = e;
      o.smileEye = 0.8 * e;
      o.headZ = -9 * e;
      o.headX = 5 * e;
      o.cheekAdd = 0.25 * e;
      o.mouthOpen = 0.4 * e;
      o.armRaiseRAdd = 0.3 * e;
    },
  },
  // 応援する
  {
    id: "cheer",
    label: "がんばれ！",
    icon: "📣",
    category: "cheer",
    scene: "相手をはげます、応援するとき",
    duration: null,
    evaluate(t, o) {
      const l = smooth((Math.sin(t * 4.2) - 0.1) / 0.25);
      const r = smooth((-Math.sin(t * 4.2) - 0.1) / 0.25);
      o.armRaiseLAdd = 1.0 * l;
      o.armRaiseRAdd = 1.0 * r;
      o.elbowL = 0.2 * l;
      o.elbowR = 0.2 * r;
      o.hopY = -8 * Math.abs(Math.sin(t * 4.2));
      o.headZ = Math.sin(t * 4.2) * 4;
      o.mouthOpen = 0.55;
      o.browAdd = -0.3;
      o.browVisible = 0.6;
      o.tailWagAdd = Math.sin(t * 8.4) * 0.5;
    },
  },
  {
    id: "fist_pump",
    label: "よしっ！",
    icon: "💪",
    category: "cheer",
    scene: "「任せて！」とやる気を見せるとき",
    duration: 1.4,
    evaluate(t, o) {
      const pump = bump(t, 0.45, 0.18);
      const hold = env(t, 1.4, 0.15, 0.45);
      o.armRaiseRAdd = 1.0 * hold;
      o.armWaveR = 0.06 * pump;
      o.elbowR = (-0.2 + 0.3 * pump) * hold;
      o.hopY = 8 * bump(t, 0.25, 0.1) - 10 * pump;
      o.headY = 5 * pump;
      o.browAdd = -0.45 * hold;
      o.browVisible = 0.8 * hold;
      o.mouthOpen = 0.5 * pump;
    },
  },
  // 待機・その他
  {
    id: "look_around",
    label: "きょろきょろ",
    icon: "👀",
    category: "idle",
    scene: "相手の返事を待っているとき",
    duration: null,
    evaluate(t, o) {
      const look = Math.tanh(Math.sin(t * 0.9) * 2.5);
      o.gazeX = look * 0.75;
      o.headX = look * 10;
      o.headZ = -look * 3;
      o.headY = Math.sin(t * 1.8) * 2;
      o.tailWagAdd = look * 0.25;
    },
  },
  {
    id: "breeze",
    label: "そよ風",
    icon: "🍃",
    category: "idle",
    scene: "待機中の雰囲気づくり",
    duration: null,
    evaluate(t, o) {
      const gust =
        0.55 + 0.35 * Math.sin(t * 1.45) + 0.18 * Math.sin(t * 3.6 + 0.9);
      o.windAdd = gust * 0.85;
      o.headZ = -gust * 3.2 + Math.sin(t * 1.1) * 2.2;
      o.headX = Math.sin(t * 0.85) * 4.5;
      o.bodyX = gust * 0.06;
      o.tailWagAdd = gust * 0.35;
    },
  },
  {
    id: "sleepy",
    label: "うとうと",
    icon: "😪",
    category: "idle",
    scene: "長く話しかけられていないとき（夜の時間など）",
    duration: null,
    evaluate(t, o) {
      const cycle = (t % 4.5) / 4.5;
      const droop =
        cycle < 0.85 ? smooth(cycle / 0.85) : 1 - smooth((cycle - 0.85) / 0.06);
      o.headY = -16 * droop;
      o.headZ = 8 * droop;
      closeEyes(o, 0.95 * droop);
      o.hopY = 4 * droop;
      o.armRaiseAdd = -0.08 * droop;
    },
  },
  {
    id: "stretch",
    label: "のび",
    icon: "🙆",
    category: "idle",
    scene: "ひと区切りついたとき、休憩の合図",
    duration: 3.0,
    evaluate(t, o) {
      const e = env(t, 3.0, 0.8, 0.8);
      o.armRaiseAdd = 1.0 * e;
      o.elbowL = -0.3 * e;
      o.elbowR = -0.3 * e;
      o.wristL = 0.25 * e;
      o.wristR = 0.25 * e;
      o.squash = 0.05 * e;
      o.hopY = -8 * e;
      o.headY = 10 * e;
      closeEyes(o, 1 * e);
      o.mouthOpen = 0.5 * bump(t, 1.5, 0.5);
      o.tailWagAdd = 0.3 * e;
    },
  },
];

export const MOTION_BY_ID = new Map(MOTION_LIBRARY.map((m) => [m.id, m]));
