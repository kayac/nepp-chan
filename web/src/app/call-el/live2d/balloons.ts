import { PAUSE_MS } from "./replyTiming";
import { splitWords } from "./splitWords";
import type { ReplyLine, TalkLine } from "./talkLines";

export type Stage = "shown" | "leaving" | "gone";

/** from から until までに、1 つのバルーンに入った文字数。途中で変わったら、いちばん少ない数 */
export type LimitDuring = (from: number, until: number) => number;

export interface Balloon {
  /** 入る文字数が変わって分け直しても、同じ所から始まる文は同じ key になる */
  key: string;
  line: TalkLine;
  /** 全文がまだなら undefined */
  words?: string;
  first: boolean;
  last: boolean;
  at: number;
  leavesAt: number;
}

/** index.css の balloon-out と同じ長さ */
export const LEAVING_MS = 1200;
const TEXT_WAIT_MS = 5000;
const AFTER_REPLY_MS = 2000;
const READING_BASE_MS = 4000;
const GAP_BASE_MS = 600;
const LETTER_MS = 80;
const CALLER_GAP_MS = 400;
const NEXT_WAIT_MS = 1000;

// 仮の値。本物の声では合わせていない。かなと記号は textToPhonemes の長さに寄せ、あちらが数えない漢字と数字は 2 音とみなす
const VOICE_MS: [RegExp, number][] = [
  [/[ゃゅょぁぃぅぇぉャュョァィゥェォ]/, 0],
  [/[\p{Script=Han}\d０-９]/u, 250],
  [/[、，\s]/, 180],
  [/[。！？!?♪]/, 260],
  [/[\p{Letter}ー〜]/u, 125],
];

const voiceMs = (text: string) =>
  [...text].reduce(
    (sum, letter) =>
      sum + (VOICE_MS.find(([kind]) => kind.test(letter))?.[1] ?? 0),
    0,
  );

const readingGap = (words: string) =>
  GAP_BASE_MS + words.trim().length * LETTER_MS;

/** 話し終わってから遅れすぎた全文は、浮かべずに見返しにだけ出す */
const floatingText = (line: TalkLine) => {
  if (line.from === "caller") return line.text;
  const { textAt, endedAt = Number.POSITIVE_INFINITY } = line.reply;
  return textAt !== undefined && textAt <= endedAt + TEXT_WAIT_MS
    ? line.text
    : undefined;
};

/** 話し終わりが分かるのは、音が途切れてから PAUSE_MS たったとき */
const heardUntil = ({ reply }: ReplyLine) =>
  (reply.endedAt ?? Number.POSITIVE_INFINITY) + PAUSE_MS;

/** これより後の文は出さない */
const stoppedAt = (line: TalkLine) => {
  if (line.from === "caller") return Number.POSITIVE_INFINITY;
  const { cut, endedAt } = line.reply;
  return (
    line.interruptedAt ??
    (cut ? endedAt : undefined) ??
    Number.POSITIVE_INFINITY
  );
};

/** 待ち合わせる次の行。返事の最中の相づちは、返事を待たせず、返事も待たない */
const nextOf = (lines: TalkLine[], i: number) => {
  const line = lines[i];
  const next = lines.findIndex(
    ({ from, at }, j) =>
      j > i &&
      !(line.from === "reply" && from === "caller" && at < heardUntil(line)),
  );
  return next < 0 ? Number.POSITIVE_INFINITY : next;
};

const piecesOf = (line: TalkLine, text: string, limit: number) => {
  const original = line.from === "reply" ? line.original : undefined;
  // 直された文の後ろには「...」が付くことがある
  const said = text.replace(/[\s.…]+$/, "");
  if (!said || !original?.startsWith(said)) return splitWords(text, limit);
  // 言えた所までに直されても、もう出した文の切れ目は動かさない
  return splitWords(original, limit)
    .map(({ start, text: part }) => ({
      start,
      text: part.slice(0, Math.max(said.length - start, 0)),
    }))
    .filter((piece) => piece.text.trim());
};

const queue = (
  lines: TalkLine[],
  limitOf: (line: TalkLine) => number,
  latestOnly: boolean,
) => {
  const finished: { next: number; at: number }[] = [];
  return lines.flatMap((line, i) => {
    const text = floatingText(line) ?? "";
    const pieces = piecesOf(line, text, limitOf(line));
    const reply = line.from === "reply" ? line.reply : undefined;
    const textAt = reply?.textAt ?? 0;
    const endedAt = reply ? (reply.endedAt ?? Number.POSITIVE_INFINITY) : 0;
    const voiceAt = (start: number) =>
      line.from === "reply"
        ? Math.min(line.at + voiceMs(text.slice(0, start)), heardUntil(line))
        : 0;

    const next = nextOf(lines, i);
    // 最新だけのときは、急いで替えると前の文が読めない
    const deadline = latestOnly
      ? Number.POSITIVE_INFINITY
      : (lines[next]?.at ?? Number.POSITIVE_INFINITY) + NEXT_WAIT_MS;
    const startsAt = Math.max(
      line.at,
      ...finished.filter((before) => before.next <= i).map(({ at }) => at),
    );
    const times = [startsAt];
    let shownAt = Math.max(startsAt, textAt);
    for (const [j, { start }] of pieces.slice(1).entries()) {
      const gap =
        reply || latestOnly ? readingGap(pieces[j].text) : CALLER_GAP_MS;
      shownAt = Math.min(Math.max(voiceAt(start), shownAt + gap), deadline);
      if (shownAt > stoppedAt(line)) break;
      times.push(shownAt);
    }
    const lastAt = times[times.length - 1];
    const lastWords = latestOnly && pieces[times.length - 1]?.text;
    finished.push({
      next,
      at: lastWords ? Math.max(lastAt, textAt) + readingGap(lastWords) : lastAt,
    });

    let leavesAt = 0;
    return times.map((at, j): Balloon => {
      const words = pieces[j]?.text.trim();
      const last = j === times.length - 1;
      leavesAt =
        words === undefined
          ? endedAt + TEXT_WAIT_MS
          : Math.max(
              leavesAt,
              Math.max(at, textAt) + READING_BASE_MS + words.length * LETTER_MS,
              last ? endedAt + AFTER_REPLY_MS : times[j + 1],
            );
      return {
        key: `${line.id}-${pieces[j]?.start ?? 0}`,
        line,
        words,
        first: j === 0,
        last,
        at,
        leavesAt,
      };
    });
  });
};

/**
 * 声になった会話を、出す時刻の付いた 1 文ずつに広げる。
 * 左右とも最新の 1 つしか出さないとき（latestOnly）は、次の文が前の文を消すので、
 * 左右で待ち合わせず、どちらも読める間を空ける
 */
export const balloonsOf = (
  lines: TalkLine[],
  limitDuring: LimitDuring,
  latestOnly: boolean,
) => {
  // 帯の高さは返事の顔で変わる。次の返事が始まったら、もう出した文は分け直さない
  const limitOf = (line: TalkLine) =>
    limitDuring(
      line.at,
      lines.find(({ from, at }) => from === "reply" && at > line.at)?.at ??
        Number.POSITIVE_INFINITY,
    );
  if (!latestOnly)
    return queue(lines, limitOf, false).sort((a, b) => a.at - b.at);
  return (["reply", "caller"] as const).flatMap((from) =>
    queue(
      lines.filter((line) => line.from === from),
      limitOf,
      true,
    ),
  );
};

export const stageAt = (
  { at, leavesAt }: Balloon,
  time: number,
): Stage | undefined => {
  if (time < at) return undefined;
  if (time < leavesAt) return "shown";
  return time < leavesAt + LEAVING_MS ? "leaving" : "gone";
};

/** 見え方が次に変わる時刻。もう変わらなければ Infinity */
export const nextChangeAt = (balloons: Balloon[], time: number) =>
  Math.min(
    ...balloons
      .flatMap(({ at, leavesAt }) => [at, leavesAt, leavesAt + LEAVING_MS])
      .filter((at) => at > time),
  );
