import { clamp, clamp01 } from "./math.js";

export const VOWELS = ["a", "i", "u", "e", "o"];

export const TALK_PRESETS = [
  {
    id: "hello",
    label: "あいさつ",
    text: "こんにちは！ねっぷちゃんだよー！きょうもいっしょにあそぼっ！",
    expr: "normal",
  },
  {
    id: "happy",
    label: "ごきげん",
    text: "えへへ、きょうはいいおてんきだねー！おさんぽいきたいなっ！",
    expr: "normal",
  },
  {
    id: "tsun",
    label: "ツンデレ",
    text: "むーっ！べつにてれてなんかいないしっ！ほんとだよっ！",
    expr: "tsun",
  },
  {
    id: "aiueo",
    label: "あいうえお",
    text: "あー、いー、うー、えー、おー！あいうえおっ！",
    expr: "normal",
  },
];

const KANJI_HINTS = [
  ["こんにちは", "こんにちは"],
  ["こんばんは", "こんばんは"],
  ["おはよう", "おはよう"],
  ["ありがとう", "ありがとう"],
  ["ねっぷちゃん", "ねっぷちゃん"],
  ["北海道", "ほっかいどう"],
  ["今日", "きょう"],
  ["天気", "てんき"],
  ["元気", "げんき"],
  ["一緒", "いっしょ"],
  ["照れ", "てれ"],
  ["嬉し", "うれし"],
  ["楽し", "たのし"],
  ["可愛", "かわい"],
  ["雪", "ゆき"],
  ["風", "かぜ"],
  ["声", "こえ"],
  ["私", "わたし"],
  ["僕", "ぼく"],
  ["好き", "すき"],
];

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
  closed: 0.0,
};

function toHiragana(str) {
  let out = str;
  for (const [k, v] of KANJI_HINTS) {
    out = out.split(k).join(v);
  }
  let res = "";
  for (const ch of out) {
    const code = ch.charCodeAt(0);
    if (code >= 0x30a1 && code <= 0x30f6) {
      res += String.fromCharCode(code - 0x60);
    } else {
      res += ch;
    }
  }
  return res;
}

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

function sampleTimeline(timeline, timeSec, loop = false) {
  let total = 0;
  for (const seg of timeline) total += seg.duration;
  if (total <= 0) {
    return { vowel: "closed", open: 0, accent: 0, finished: true };
  }

  let t = timeSec;
  if (loop) {
    t = ((timeSec % total) + total) % total;
  } else if (t >= total) {
    return { vowel: "closed", open: 0, accent: 0, finished: true };
  }

  let acc = 0;
  for (const seg of timeline) {
    if (t < acc + seg.duration) {
      const local = (t - acc) / Math.max(0.001, seg.duration);
      const env =
        seg.vowel === "closed"
          ? 0
          : Math.sin(Math.min(1, local * 1.15) * Math.PI * 0.85) * 0.9 + 0.1;
      return {
        vowel: seg.vowel,
        open: seg.open * env,
        accent: seg.accent * env,
        finished: false,
      };
    }
    acc += seg.duration;
  }
  return { vowel: "closed", open: 0, accent: 0, finished: !loop };
}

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
    this.activeVowel = "closed";

    this.manualVowel = "auto";

    this.textPlaying = false;
    this.textTimeline = [];
    this.textTime = 0;
    this.onTextEnd = null;

    this.micActive = false;
    this.audioCtx = null;
    this.analyser = null;
    this.micStream = null;
    this.freqBuf = null;
    this.timeBuf = null;
  }

  setManualVowel(v) {
    this.manualVowel = v;
  }

  playText(text, { speak = false, rate = 1.0, onEnd = null } = {}) {
    this.stopText();
    const timeline = textToPhonemes(text, rate);
    this.textTimeline = timeline;
    this.textTime = 0;
    this.textPlaying = true;
    this.manualVowel = "auto";
    this.onTextEnd = onEnd;

    if (speak && typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
        const utt = new SpeechSynthesisUtterance(text);
        utt.lang = "ja-JP";
        utt.rate = clamp(rate, 0.7, 1.5);
        utt.pitch = 1.25;
        const voices = window.speechSynthesis.getVoices();
        const jp =
          voices.find(
            (v) =>
              v.lang.startsWith("ja") &&
              /Kyoko|O-Ren|Haruka|Nanami/i.test(v.name),
          ) || voices.find((v) => v.lang.startsWith("ja"));
        if (jp) utt.voice = jp;
        utt.onend = () => {
          if (this.textPlaying) {
            this.textPlaying = false;
            if (this.onTextEnd) this.onTextEnd();
          }
        };
        window.speechSynthesis.speak(utt);
      } catch (err) {
        console.warn("SpeechSynthesis unavailable:", err);
      }
    }
  }

  stopText() {
    this.textPlaying = false;
    this.textTimeline = [];
    this.textTime = 0;
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
  }

  async startMic() {
    if (this.micActive) return true;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("このブラウザではマイク入力が利用できません。");
    }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const src = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.55;
    src.connect(analyser);

    this.micStream = stream;
    this.audioCtx = ctx;
    this.analyser = analyser;
    this.freqBuf = new Uint8Array(analyser.frequencyBinCount);
    this.timeBuf = new Float32Array(analyser.fftSize);
    this.micActive = true;
    this.manualVowel = "auto";
    return true;
  }

  stopMic() {
    this.micActive = false;
    if (this.micStream) {
      for (const t of this.micStream.getTracks()) t.stop();
      this.micStream = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
    this.analyser = null;
  }

  sampleMic() {
    if (!this.micActive || !this.analyser) {
      return { vowel: "closed", open: 0, accent: 0 };
    }
    this.analyser.getFloatTimeDomainData(this.timeBuf);
    let sumSq = 0;
    for (let i = 0; i < this.timeBuf.length; i++) {
      sumSq += this.timeBuf[i] * this.timeBuf[i];
    }
    const rms = Math.sqrt(sumSq / this.timeBuf.length);
    const open = clamp01((rms - 0.015) * 9.5);
    if (open < 0.08) {
      return { vowel: "closed", open: 0, accent: 0 };
    }

    this.analyser.getByteFrequencyData(this.freqBuf);
    const sr = this.audioCtx.sampleRate || 48000;
    const binHz = sr / this.analyser.fftSize;
    const bandAvg = (loHz, hiHz) => {
      const a = Math.max(1, Math.floor(loHz / binHz));
      const b = Math.min(this.freqBuf.length - 1, Math.ceil(hiHz / binHz));
      let s = 0;
      for (let i = a; i <= b; i++) s += this.freqBuf[i];
      return s / Math.max(1, b - a + 1);
    };

    const fLow = bandAvg(220, 560);
    const fMid = bandAvg(560, 1250);
    const fHigh = bandAvg(1250, 2900);
    return {
      vowel: vowelFromBands(fLow, fMid, fHigh, open),
      open,
      accent: open,
    };
  }

  step(
    dt,
    {
      isTalkMotion = false,
      motionTime = 0,
      sliderMouthOpen = 0,
      defaultVowel = "a",
    } = {},
  ) {
    let targetVowel = "closed";
    let targetOpen = sliderMouthOpen;
    let targetEnergy = 0;

    if (this.micActive) {
      const m = this.sampleMic();
      targetVowel = m.vowel;
      targetOpen = Math.max(sliderMouthOpen, m.open);
      targetEnergy = m.accent;
    } else if (this.textPlaying) {
      this.textTime += dt;
      const s = sampleTimeline(this.textTimeline, this.textTime, false);
      targetVowel = s.vowel;
      targetOpen = Math.max(sliderMouthOpen, s.open);
      targetEnergy = s.accent;
      if (s.finished) {
        this.textPlaying = false;
        if (this.onTextEnd) {
          const cb = this.onTextEnd;
          this.onTextEnd = null;
          cb();
        }
      }
    } else if (this.manualVowel !== "auto") {
      targetVowel = this.manualVowel;
      if (targetVowel === "closed") {
        targetOpen = 0;
      } else {
        targetOpen =
          sliderMouthOpen > 0.05
            ? sliderMouthOpen
            : VOWEL_OPEN_LEVEL[targetVowel];
      }
    } else if (isTalkMotion) {
      const s = sampleTimeline(LOOP_TALK_TIMELINE, motionTime, true);
      targetVowel = s.vowel;
      targetOpen = Math.max(sliderMouthOpen, s.open);
      targetEnergy = s.accent;
    } else if (sliderMouthOpen > 0.04) {
      targetVowel = defaultVowel || "a";
      targetOpen = sliderMouthOpen;
    }

    const rate = 1 - Math.exp(-22 * dt);
    for (const v of VOWELS) {
      const goal = targetVowel === v && targetOpen > 0.04 ? 1.0 : 0.0;
      this.weights[v] += (goal - this.weights[v]) * rate;
      if (this.weights[v] < 0.004) this.weights[v] = 0;
    }
    this.open += (targetOpen - this.open) * (1 - Math.exp(-24 * dt));
    this.energy += (targetEnergy - this.energy) * (1 - Math.exp(-10 * dt));
    this.activeVowel = targetOpen > 0.06 ? targetVowel : "closed";

    return {
      vowel: this.activeVowel,
      open: this.open,
      energy: this.energy,
      weights: { ...this.weights },
      isSpeaking: this.textPlaying || this.micActive || isTalkMotion,
    };
  }
}
