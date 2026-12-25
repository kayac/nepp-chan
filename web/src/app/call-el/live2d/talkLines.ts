import { FACE_LABELS } from "./emotionMotions";
import { isMissed, type ReplyTiming } from "./replyTiming";

interface CallerLine {
  id: number;
  from: "caller";
  at: number;
  clock: number;
  text: string;
}

export interface ReplyLine {
  id: number;
  from: "reply";
  at: number;
  clock: number;
  spoken: boolean;
  text?: string;
  original?: string;
  interruptedAt?: number;
  reply: ReplyTiming;
}

export type TalkLine = CallerLine | ReplyLine;

export const endTagsOf = (line: TalkLine) => {
  if (line.from === "caller") return [];
  if (!line.spoken) return ["声になる前に終了"];
  return line.reply.cut || line.original ? ["途中まで"] : [];
};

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
