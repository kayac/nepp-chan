import { clamp } from "./math.js";

const VOWELS = ["a", "i", "u", "e", "o"];

export const CLOSED_MOUTH = { vowel: "closed", open: 0, accent: 0 };

const KANA_VOWEL = {
  あ: "a",
  か: "a",
  さ: "a",
  た: "a",
  な: "a",
  は: "a",
  ま: "a",
  や: "a",
  ら: "a",
  わ: "a",
  が: "a",
  ざ: "a",
  だ: "a",
  ば: "a",
  ぱ: "a",
  ぁ: "a",
  ゃ: "a",
  ゎ: "a",
  い: "i",
  き: "i",
  し: "i",
  ち: "i",
  に: "i",
  ひ: "i",
  み: "i",
  り: "i",
  ゐ: "i",
  ぎ: "i",
  じ: "i",
  ぢ: "i",
  び: "i",
  ぴ: "i",
  ぃ: "i",
  う: "u",
  く: "u",
  す: "u",
  つ: "u",
  ぬ: "u",
  ふ: "u",
  む: "u",
  ゆ: "u",
  る: "u",
  ぐ: "u",
  ず: "u",
  づ: "u",
  ぶ: "u",
  ぷ: "u",
  ぅ: "u",
  ゅ: "u",
  ゔ: "u",
  え: "e",
  け: "e",
  せ: "e",
  て: "e",
  ね: "e",
  へ: "e",
  め: "e",
  れ: "e",
  ゑ: "e",
  げ: "e",
  ぜ: "e",
  で: "e",
  べ: "e",
  ぺ: "e",
  ぇ: "e",
  お: "o",
  こ: "o",
  そ: "o",
  と: "o",
  の: "o",
  ほ: "o",
  も: "o",
  よ: "o",
  ろ: "o",
  を: "o",
  ご: "o",
  ぞ: "o",
  ど: "o",
  ぼ: "o",
  ぽ: "o",
  ぉ: "o",
  ょ: "o",
};

const SMALL_MODIFIERS = new Set([
  "ゃ",
  "ゅ",
  "ょ",
  "ぁ",
  "ぃ",
  "ぅ",
  "ぇ",
  "ぉ",
]);

const VOWEL_OPEN_LEVEL = {
  a: 0.96,
  i: 0.72,
  u: 0.68,
  e: 0.86,
  o: 0.9,
};

const toHiragana = (text) =>
  text.replace(/[\u30a1-\u30f6]/g, (letter) =>
    String.fromCharCode(letter.charCodeAt(0) - 0x60),
  );

export function textToPhonemes(rawText, speed = 1.0) {
  const text = toHiragana(String(rawText || "").trim());
  const baseDur = 0.125 / clamp(speed, 0.5, 2.0);
  const items = [];
  let lastVowel = "a";

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if ("、,， 　".includes(ch)) {
      items.push({
        vowel: "closed",
        open: 0,
        duration: baseDur * 1.45,
        accent: 0,
      });
      continue;
    }
    if ("。.！!？?♪\n".includes(ch)) {
      items.push({
        vowel: "closed",
        open: 0,
        duration: baseDur * 2.1,
        accent: 0,
      });
      continue;
    }
    if (ch === "ー" || ch === "〜" || ch === "~") {
      if (items.length > 0 && items[items.length - 1].vowel !== "closed") {
        items[items.length - 1].duration += baseDur * 1.15;
      } else {
        items.push({
          vowel: lastVowel,
          open: VOWEL_OPEN_LEVEL[lastVowel],
          duration: baseDur * 1.15,
          accent: 0.4,
        });
      }
      continue;
    }
    if (ch === "っ") {
      items.push({
        vowel: "closed",
        open: 0.05,
        duration: baseDur * 0.72,
        accent: 0.2,
      });
      continue;
    }
    if (ch === "ん") {
      items.push({
        vowel: "closed",
        open: 0.08,
        duration: baseDur * 0.9,
        accent: 0.25,
      });
      continue;
    }

    let v = KANA_VOWEL[ch];
    if (v) {
      if (next && SMALL_MODIFIERS.has(next)) {
        v = KANA_VOWEL[next] || v;
        i++;
      }
      lastVowel = v;
      items.push({
        vowel: v,
        open: VOWEL_OPEN_LEVEL[v],
        duration: baseDur,
        accent: v === "a" || v === "o" ? 0.95 : 0.72,
      });
      continue;
    }

    const lower = ch.toLowerCase();
    if (VOWELS.includes(lower)) {
      lastVowel = lower;
      items.push({
        vowel: lower,
        open: VOWEL_OPEN_LEVEL[lower],
        duration: baseDur,
        accent: 0.8,
      });
    } else if (lower === "n") {
      items.push({
        vowel: "closed",
        open: 0.08,
        duration: baseDur * 0.7,
        accent: 0.2,
      });
    }
  }

  items.push({ vowel: "closed", open: 0, duration: baseDur * 1.2, accent: 0 });
  return items;
}

const LOOP_TALK_TIMELINE = textToPhonemes(
  "こんにちは！ねっぷちゃんだよー！えへへ、あいうえおっ！きょうもたのしくおしゃべりしようねー！",
  1.08,
);

const LOOP_TALK_SEC = LOOP_TALK_TIMELINE.reduce(
  (sum, { duration }) => sum + duration,
  0,
);

export const loopTalkMouth = (timeSec) => {
  const t = timeSec % LOOP_TALK_SEC;
  let acc = 0;
  for (const { vowel, open, accent, duration } of LOOP_TALK_TIMELINE) {
    if (t < acc + duration) {
      const local = (t - acc) / duration;
      const env =
        vowel === "closed"
          ? 0
          : Math.sin(Math.min(1, local * 1.15) * Math.PI * 0.85) * 0.9 + 0.1;
      return { vowel, open: open * env, accent: accent * env };
    }
    acc += duration;
  }
  return CLOSED_MOUTH;
};

export function vowelFromBands(low, mid, high, open) {
  const total = low + mid + high + 1e-4;
  const lowShare = low / total;
  const midShare = mid / total;
  const highShare = high / total;
  if (highShare > 0.34 && midShare < 0.36) return "i";
  if (highShare > 0.28 && midShare >= 0.32) return "e";
  if (lowShare > 0.5 && open < 0.55) return "u";
  if (lowShare > 0.42 && midShare > 0.32) return "o";
  return "a";
}

export class LipSyncController {
  constructor() {
    this.weights = { a: 0, i: 0, u: 0, e: 0, o: 0 };
    this.open = 0;
    this.energy = 0;
  }

  step(dt, { vowel, open, accent }) {
    const rate = 1 - Math.exp(-22 * dt);
    for (const v of VOWELS) {
      const goal = vowel === v && open > 0.04 ? 1.0 : 0.0;
      this.weights[v] += (goal - this.weights[v]) * rate;
      if (this.weights[v] < 0.004) this.weights[v] = 0;
    }
    this.open += (open - this.open) * (1 - Math.exp(-24 * dt));
    this.energy += (accent - this.energy) * (1 - Math.exp(-10 * dt));

    return {
      open: this.open,
      energy: this.energy,
      weights: { ...this.weights },
    };
  }
}
