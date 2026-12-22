export const EMOTION_LABELS = {
  neutral: "ふつう",
  greeting: "あいさつ",
  joy: "うれしい",
  fun: "楽しい",
  shy: "照れる",
  cheer: "応援する",
  guide: "案内する",
  thinking: "考える",
  surprise: "驚く",
  serious: "真剣",
  pout: "ぷんぷん",
  scolded: "しゅんとする",
  comfort: "慰める",
  letdown: "残念そう",
  sad: "悲しい",
  apology: "すまなそう",
  troubled: "困る",
} as const;

export type Emotion = keyof typeof EMOTION_LABELS;

export const EMOTIONS = Object.keys(EMOTION_LABELS) as Emotion[];
