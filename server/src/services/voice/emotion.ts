import type { ChoiceQuestion } from "@mastra/core/classifier";
import type { Emotion } from "@nepp-chan/shared/constants/emotions";
import { createRequestContext } from "~/mastra/request-context";
import { newTurnId } from "~/services/analytics/llm-usage";
import { decide } from "~/services/decision/decider";

const CONFIDENCE_THRESHOLD = 0.4;

const emotionQuestion = {
  type: "choice",
  instructions:
    "ねっぷちゃん（村のキャラクター。明るくて、相手思い）が電話で話すときに見せる顔を 1 つ選ぶ。相手のことばは、それを聞いたねっぷちゃんがどんな顔で返事をするかで選ぶ。相手と同じ気持ちの顔とは限らない。ねっぷちゃんのせりふは、その内容と口調に合う顔を選ぶ。両方あるときは、せりふを優先する。",
  criteria: {
    neutral:
      "どの気持ちも表れない、ふつうの受け答えや相づち。ほかに少しでも合うものがあれば、そちらを選ぶ。",
    greeting: "始まりや終わりのあいさつ、名乗り、またね。",
    joy: "良い知らせ、うまくいったこと、お礼を喜ぶ。",
    fun: "遊び、冗談、なぞなぞ、楽しみな予定の話で、わくわくしている。",
    shy: "ほめられたり、かわいいと言われたりして照れる。",
    cheer:
      "これから何かにいどむ人、緊張や不安のある人をはげます。きっとできる、がんばって。",
    guide:
      "場所、時間、行き方、手順などの情報を伝える。相手がそれをたずねている。",
    thinking:
      "答えを考えている、迷っている、調べている。相手が意見や考えをたずねている。",
    surprise:
      "危なくない、意外な話やめずらしい話に驚く。危険の知らせは serious にする。",
    serious:
      "命やけがに関わる危険を伝える、気をつけるよう言う。クマなどの動物、火事や煙、吹雪、大雨、地震、事故、急病。",
    pout: "ねっぷちゃん自身がむくれる。せりふが怒った口調や文句になっている。相手にからかわれた。",
    scolded:
      "ねっぷちゃんが叱られて、しゅんとする。相手がねっぷちゃんに怒っている、どなっている、責めている、あきれて突きはなしている。せりふが、叱られて落ちこんでいる。",
    comfort:
      "悲しい、つらい、さみしい思いをしている相手に、やさしく寄りそう。電話の相手が、別れ、死、病気、けが、ひとりぼっち、悩みなど、自分のつらい話をしている。せりふが、相手をいたわっている。",
    letdown:
      "楽しみや期待がはずれて、がっかりする。中止、売り切れ、間に合わない、負けた、うまくいかなかった。相手が残念がっている。",
    sad: "悲しいのは、ねっぷちゃん自身。せりふで、自分のさみしさや涙、もう会えないつらさを話している。相手から、きらい、お別れと言われた。",
    apology:
      "せりふで、ごめんね、すみませんと謝っている。相手が怒らずに、ねっぷちゃんの案内がまちがっていた、困ったと伝えている。",
    troubled:
      "分からない、できない、答えられない。無理なことやできないことを頼まれた。",
  } satisfies Record<Emotion, string>,
} as const satisfies ChoiceQuestion;

interface CallWords {
  caller?: string;
  reply?: string;
}

const buildState = ({ caller, reply }: CallWords) => [
  ...(caller ? [{ from: "電話の相手", text: caller }] : []),
  ...(reply ? [{ from: "ねっぷちゃん", text: reply }] : []),
];

/** 判定できないときと、どの気持ちか自信が無いときは null。ふつうにすると、悲しい話を笑った顔で聞くことになる */
export const judgeEmotion = async ({
  env,
  words,
}: {
  env: CloudflareBindings;
  words: CallWords;
}): Promise<Emotion | null> => {
  const answers = await decide(
    createRequestContext({
      db: env.DB,
      env,
      usagePlatform: "voice",
      usageTurnId: newTurnId(),
    }),
    { source: "intent-classify", agent: "call-emotion" },
    buildState(words),
    { emotion: emotionQuestion },
  );
  const { choice, probabilities } = answers?.emotion ?? {};
  if (!choice) return null;
  const confidence = probabilities?.[choice] ?? 0;
  return confidence >= CONFIDENCE_THRESHOLD ? choice : null;
};
