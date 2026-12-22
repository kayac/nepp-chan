import { FACE_LABELS } from "./emotionMotions";
import { isMissed, type ReplyTiming } from "./replyTiming";

interface CallerLine {
  id: number;
  from: "caller";
  at: number;
  /** 見返しに出す時刻。performance.now は PC のスリープ中に止まることがあるので、別に持つ */
  clock: number;
  text: string;
}

export interface ReplyLine {
  id: number;
  from: "reply";
  /** 声が出たとき。声になる前は、全文が届いたとき */
  at: number;
  clock: number;
  /** 前の返事から音が途切れずに続くと、soundAt が無いまま声になる */
  spoken: boolean;
  text?: string;
  /** text が言えた所までに直されたときの、元の全文。音の途切れのあいだに割り込まれると、reply.cut は付かない */
  original?: string;
  /** 相手が割り込んだとき。音の途切れのあいだなら、言い終えたのかは分からないので、札は付けない */
  interruptedAt?: number;
  reply: ReplyTiming;
}

/** 会話のことば。画面の中だけに持つ */
export type TalkLine = CallerLine | ReplyLine;

export const endTagsOf = (line: TalkLine) => {
  if (line.from === "caller") return [];
  if (!line.spoken) return ["声になる前に終了"];
  return line.reply.cut || line.original ? ["途中まで"] : [];
};

/** 実際に見せた顔だけ */
export const faceTagsOf = (line: TalkLine) => {
  if (line.from === "caller") return [];
  const { face, shownAt } = line.reply;
  const shown = face && face !== "neutral" && shownAt !== undefined;
  return shown ? [FACE_LABELS[face]] : [];
};

export const reviewTagsOf = (line: TalkLine) => {
  const missed =
    line.from === "reply" && !line.original && isMissed(line.reply);
  return [
    ...endTagsOf(line),
    ...faceTagsOf(line),
    ...(missed ? ["顔は間に合わず"] : []),
  ];
};
