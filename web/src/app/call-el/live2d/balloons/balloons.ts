import { PAUSE_MS } from "../replyTiming";
import type { ReplyLine, TalkLine } from "../talkLines";
import { type Piece, splitWords } from "./splitWords";

export type Stage = "shown" | "leaving" | "gone";

export type LimitDuring = (from: number, until: number) => number;

export interface Balloon {
  key: string;
  line: TalkLine;
  words?: string;
  first: boolean;
  last: boolean;
  at: number;
  leavesAt: number;
}

export const LEAVING_MS = 1200;
const NEVER = Number.POSITIVE_INFINITY;
const TEXT_WAIT_MS = 5000;
const AFTER_REPLY_MS = 2000;
const READING_BASE_MS = 4000;
const GAP_BASE_MS = 600;
const LETTER_MS = 80;
const CALLER_GAP_MS = 400;
const NEXT_WAIT_MS = 1000;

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

const floatingText = (line: TalkLine) => {
  if (line.from === "caller") return line.text;
  const { textAt, endedAt = NEVER } = line.reply;
  return textAt !== undefined && textAt <= endedAt + TEXT_WAIT_MS
    ? line.text
    : undefined;
};

const textAtOf = (line: TalkLine) =>
  line.from === "reply" ? (line.reply.textAt ?? 0) : 0;

const endedAtOf = (line: TalkLine) =>
  line.from === "reply" ? (line.reply.endedAt ?? NEVER) : 0;

const heardUntil = (line: ReplyLine) => endedAtOf(line) + PAUSE_MS;

const stoppedAt = (line: TalkLine) => {
  if (line.from === "caller") return NEVER;
  const { cut, endedAt } = line.reply;
  return line.interruptedAt ?? (cut ? endedAt : undefined) ?? NEVER;
};

const voiceReaches = (line: TalkLine, saidBefore: string) =>
  line.from === "reply"
    ? Math.min(line.at + voiceMs(saidBefore), heardUntil(line))
    : 0;

const nextOf = (lines: TalkLine[], i: number) => {
  const line = lines[i];
  const next = lines.findIndex(
    ({ from, at }, j) =>
      j > i &&
      !(line.from === "reply" && from === "caller" && at < heardUntil(line)),
  );
  return next < 0 ? lines.length : next;
};

const piecesOf = (line: TalkLine, text: string, limit: number) => {
  const original = line.from === "reply" ? line.original : undefined;
  const said = text.replace(/[\s.…]+$/, "");
  if (!said || !original?.startsWith(said)) return splitWords(text, limit);
  return splitWords(original, limit)
    .map(({ start, text: part }) => ({
      start,
      text: part.slice(0, Math.max(said.length - start, 0)),
    }))
    .filter((piece) => piece.text.trim());
};

interface Turn {
  line: TalkLine;
  text: string;
  pieces: Piece[];
  startsAt: number;
  deadline: number;
}

const shownTimesOf = (
  { line, text, pieces, startsAt, deadline }: Turn,
  latestOnly: boolean,
) => {
  const times = [startsAt];
  let shownAt = Math.max(startsAt, textAtOf(line));
  for (const [j, { start }] of pieces.slice(1).entries()) {
    const gap =
      line.from === "reply" || latestOnly
        ? readingGap(pieces[j].text)
        : CALLER_GAP_MS;
    const ready = Math.max(
      voiceReaches(line, text.slice(0, start)),
      shownAt + gap,
    );
    shownAt = Math.min(ready, deadline);
    if (shownAt > stoppedAt(line)) break;
    times.push(shownAt);
  }
  return times;
};

const readUntil = ({ line, pieces }: Turn, times: number[]) => {
  const lastAt = times[times.length - 1];
  const lastWords = pieces[times.length - 1]?.text;
  return lastWords
    ? Math.max(lastAt, textAtOf(line)) + readingGap(lastWords)
    : lastAt;
};

const balloonsIn = ({ line, pieces }: Turn, times: number[]) => {
  let leavesAt = 0;
  return times.map((at, j): Balloon => {
    const words = pieces[j]?.text.trim();
    const last = j === times.length - 1;
    leavesAt =
      words === undefined
        ? endedAtOf(line) + TEXT_WAIT_MS
        : Math.max(
            leavesAt,
            Math.max(at, textAtOf(line)) +
              READING_BASE_MS +
              words.length * LETTER_MS,
            last ? endedAtOf(line) + AFTER_REPLY_MS : times[j + 1],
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
};

const queue = (
  lines: TalkLine[],
  limitOf: (line: TalkLine) => number,
  latestOnly: boolean,
) => {
  const finished: { next: number; at: number }[] = [];
  return lines.flatMap((line, i) => {
    const text = floatingText(line) ?? "";
    const next = nextOf(lines, i);
    const waitedFor = finished.filter((before) => before.next <= i);
    const turn: Turn = {
      line,
      text,
      pieces: piecesOf(line, text, limitOf(line)),
      startsAt: Math.max(line.at, ...waitedFor.map(({ at }) => at)),
      deadline: latestOnly ? NEVER : (lines[next]?.at ?? NEVER) + NEXT_WAIT_MS,
    };
    const times = shownTimesOf(turn, latestOnly);
    finished.push({
      next,
      at: latestOnly ? readUntil(turn, times) : times[times.length - 1],
    });
    return balloonsIn(turn, times);
  });
};

export const balloonsOf = (
  lines: TalkLine[],
  limitDuring: LimitDuring,
  latestOnly: boolean,
) => {
  const limitOf = (line: TalkLine) =>
    limitDuring(
      line.at,
      lines.find(({ from, at }) => from === "reply" && at > line.at)?.at ??
        NEVER,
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

export const nextChangeAt = (balloons: Balloon[], time: number) =>
  Math.min(
    ...balloons
      .flatMap(({ at, leavesAt }) => [at, leavesAt, leavesAt + LEAVING_MS])
      .filter((at) => at > time),
  );
