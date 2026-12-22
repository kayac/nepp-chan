import type { Emotion } from "@nepp-chan/shared/constants/emotions";
import { textToPhonemes } from "~/lib/live2d/rig/lipsync";
import type { AskEmotion } from "./judgeFace";

interface ScriptedReply {
  caller?: string;
  /** 声は字から作るので、かなで書く。2 つ以上なら、あいだで音が途切れる */
  parts: [string, ...string[]];
  /** 音が始まってから全文が届くまで。マイナスなら音より先 */
  textAfter?: number;
  thinking?: number;
  judged: Emotion | "unknown" | "timeout" | "failed";
  /** 音が始まってから、相手が割り込むまで */
  interruptedAfter?: number;
  corrected?: string;
}

export interface ReplayScript {
  replies: ScriptedReply[];
  agentHangsUp?: boolean;
}

export type ReplayStep = { at: number } & (
  | { type: "connect" | "quiet" | "interrupt" | "hangUp" }
  | { type: "caller" | "sound" | "text"; text: string }
  | { type: "correct"; text: string; corrected: string }
);

const CONNECT_MS = 1200;
const CALLER_MS = 2000;
const THINKING_MS = 800;
const BREAK_MS = 400;
const LAST_WORD_MS = 800;
const TEXT_AFTER_MS = 400;
const JUDGE_MS = 150;
const CORRECT_AFTER_MS = 300;

const GREETING: ScriptedReply = {
  parts: ["もしもし、ねっぷちゃんだよ。どうしたの？"],
  judged: "greeting",
};

const LONG_TALK: ScriptedReply[] = [
  {
    caller: "むらの ことを おしえて",
    parts: [
      "ねっぷちゃんの むらはね、もりと かわに かこまれた、とっても ちいさな むらだよ。ふゆは ゆきが たくさん つもって、あたりが まっしろに なるんだ。",
    ],
    judged: "guide",
  },
  {
    caller: "いいなあ",
    parts: ["でしょ！あそびに きてね！"],
    judged: "joy",
  },
  {
    caller:
      "でも とおいんだよね。なかなか やすみが とれなくて、ことしは いけないかも しれないんだ",
    parts: ["そっか、ざんねん。いつでも まってるよ。"],
    judged: "letdown",
  },
];

export const REPLAY_SCRIPTS = {
  everyday: {
    agentHangsUp: true,
    replies: [
      GREETING,
      {
        caller: "テストで いいてんが とれたよ",
        parts: ["わあ、すごいね！まいにち がんばってたもんね！"],
        judged: "joy",
      },
      {
        caller: "でも かってた いぬが しんじゃったんだ",
        parts: [
          "そっか、それは さみしいね。ずっと いっしょに いたんだもんね。",
        ],
        judged: "comfort",
      },
      {
        caller: "うん。さんぽが すきな こだったよ",
        parts: [
          "おさんぽ、たのしかったんだろうな。おもいで、きかせてほしいな。",
        ],
        judged: "comfort",
      },
      {
        caller: "さっき きいた バスの じかん、ちがってたよ",
        parts: ["えっ、ごめんね。ねっぷちゃん、まちがえちゃった。"],
        judged: "apology",
      },
      {
        caller: "いいよ。じゃあね",
        parts: ["うん、またね！ばいばい！"],
        judged: "greeting",
      },
    ],
  },
  textFirst: {
    replies: [
      {
        caller: "おまつりに いくんだ",
        parts: ["おまつり、いいなあ！なにを たべるの？"],
        textAfter: -500,
        judged: "fun",
      },
    ],
  },
  textSlow: {
    replies: [
      {
        caller: "かぜを ひいて ねてるんだ",
        parts: ["それは つらいね。あったかくして、ゆっくり やすんでね。"],
        textAfter: 2200,
        judged: "comfort",
      },
      {
        caller: "ひとりで さみしいよ",
        parts: ["そっか、さみしいよね。ねっぷちゃんが おはなし きくよ。"],
        textAfter: 2200,
        judged: "comfort",
      },
    ],
  },
  tooLate: {
    replies: [
      {
        caller: "きょうは ゆきだよ",
        parts: ["そうなんだ！"],
        textAfter: 2000,
        judged: "joy",
      },
      {
        caller: "ゆきだるまを つくったよ",
        parts: ["わあ、みたいな！おおきいの できた？"],
        judged: "fun",
      },
    ],
  },
  gaps: {
    replies: [
      {
        caller: "クマを みたよ",
        parts: [
          "えっ、あぶないよ。",
          "ちかづかないで。",
          "すぐ いえに はいってね。",
        ],
        judged: "serious",
      },
    ],
  },
  interrupted: {
    replies: [
      {
        caller: "えきは どこ？",
        parts: ["えきはね、やくばの まえを まっすぐ いって、みぎに まがって、"],
        judged: "guide",
        interruptedAfter: 2500,
        corrected: "えきはね、やくばの まえを",
      },
      {
        caller: "ごめん、やっぱり バスていを おしえて",
        parts: ["バスていだね。えきの すぐ まえに あるよ。"],
        judged: "guide",
      },
    ],
  },
  research: {
    replies: [
      {
        caller: "そばやさん、きょう やってる？",
        parts: ["おそば、いいね。しらべてみるね。"],
        judged: "thinking",
      },
      {
        thinking: 4000,
        parts: ["おまたせ。きょうは おやすみみたい。ざんねんだね。"],
        judged: "letdown",
      },
    ],
  },
  unjudged: {
    replies: [
      {
        caller: "あのね",
        parts: ["うん、なあに？ゆっくりで いいよ。"],
        judged: "unknown",
      },
      {
        caller: "えっとね",
        parts: ["うんうん、きいてるよ。だいじょうぶだよ。"],
        judged: "failed",
      },
      {
        caller: "やっぱり いいや",
        parts: ["そっか。また はなしたくなったら、いつでも きいてね。"],
        judged: "timeout",
      },
    ],
  },
  shortRest: {
    replies: [
      {
        caller: "あした むらに いくよ",
        parts: ["そうなんだ。それは よかったね。また おしえてね。"],
        textAfter: 2500,
        judged: "joy",
      },
      {
        caller: "うん、じゃあね",
        parts: ["うん、またね。ばいばい。"],
        textAfter: 2100,
        judged: "greeting",
      },
    ],
  },
  longWords: {
    replies: [
      {
        caller:
          "あのね、きょうは ともだちと いっしょに かわまで いって、さかなを たくさん みて、そのあと えきの そばやさんで おそばを たべたんだ。すごく おいしかった。また いきたいな。",
        parts: [
          "わあ、いいなあ、ねっぷちゃんも いっしょに かわに いって、さかなを みて、それから えきの そばやさんで、あったかい おそばを おなか いっぱい たべたかったなあ。",
        ],
        judged: "joy",
      },
      {
        caller: "むらの ふゆは どんな かんじ？",
        parts: [
          "ふゆのむらはみわたすかぎりまっしろなゆきにおおわれてとてもしずかであるくたびにきゅっきゅっとおとがするんだよ。よるは ほしが きれいだよ。",
        ],
        judged: "guide",
      },
      {
        caller: "さっきの はなし、ちがってたよ",
        parts: [
          "ごめんね、ねっぷちゃんが うっかり まちがえちゃった。ちゃんと しらべてから おはなしすれば よかったのに、あわてて こたえちゃって、ほんとうに ごめんなさい。つぎは きをつけるね。",
        ],
        judged: "scolded",
        interruptedAfter: 9000,
        corrected:
          "ごめんね、ねっぷちゃんが うっかり まちがえちゃった。ちゃんと しらべてから おはなしすれば よかったのに、あわてて",
      },
      {
        caller: "いいよ、ありがとう",
        parts: ["どういたしまして。"],
        judged: "joy",
      },
    ],
  },
  long: {
    agentHangsUp: true,
    replies: Array.from({ length: 6 }, () => LONG_TALK).flat(),
  },
} as const satisfies Record<string, ReplayScript>;

export type ReplayId = keyof typeof REPLAY_SCRIPTS;

export const REPLAY_LABELS: Record<ReplayId, string> = {
  everyday: "ひととおり",
  textFirst: "全文が先",
  textSlow: "全文が遅い",
  tooLate: "間に合わない",
  gaps: "音の途切れ",
  interrupted: "割り込み",
  research: "調べもの",
  unjudged: "判定できない",
  shortRest: "残りが短い",
  longWords: "長い文",
  long: "長い会話",
};

const textOf = ({ parts }: ScriptedReply) => parts.join("");

export const spokenMs = (text: string) =>
  textToPhonemes(text).reduce((sum, { duration }) => sum + duration, 0) * 1000;

export const planReplay = ({ replies, agentHangsUp }: ReplayScript) => {
  const steps: ReplayStep[] = [{ at: CONNECT_MS, type: "connect" }];
  let at = CONNECT_MS;
  for (const reply of replies) {
    if (reply.caller) {
      at += CALLER_MS;
      steps.push({ at, type: "caller", text: reply.caller });
    }
    const textAfter = reply.textAfter ?? TEXT_AFTER_MS;
    const start =
      at + (reply.thinking ?? THINKING_MS) + Math.max(0, -textAfter);
    const cutAt = start + (reply.interruptedAfter ?? Number.POSITIVE_INFINITY);
    const spoken: ReplayStep[] = [
      { at: start + textAfter, type: "text", text: textOf(reply) },
    ];
    at = start;
    for (const [i, text] of reply.parts.entries()) {
      if (i > 0) at += BREAK_MS;
      spoken.push({ at, type: "sound", text });
      at += spokenMs(text);
      spoken.push({ at, type: "quiet" });
    }
    steps.push(...spoken.filter((step) => step.at < cutAt));
    if (cutAt < at) {
      at = cutAt;
      steps.push({ at, type: "interrupt" });
      if (reply.corrected)
        steps.push({
          at: at + CORRECT_AFTER_MS,
          type: "correct",
          text: textOf(reply),
          corrected: reply.corrected,
        });
    }
  }
  if (agentHangsUp) steps.push({ at: at + LAST_WORD_MS, type: "hangUp" });
  return steps.sort((a, b) => a.at - b.at);
};

/** 判定の口の代わり。台本に書いた気持ちを、本物と同じくらいの間を置いて返す */
export const answerFromScript =
  ({ replies }: ReplayScript): AskEmotion =>
  (words, signal) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")));
      const judged =
        replies.find((reply) => textOf(reply) === words.reply)?.judged ??
        "failed";
      if (judged === "timeout") return;
      setTimeout(() => {
        if (judged === "failed") reject(new Error("判定に失敗しました"));
        else resolve(judged === "unknown" ? null : judged);
      }, JUDGE_MS);
    });
