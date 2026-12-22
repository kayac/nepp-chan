import type { Face } from "./emotionMotions";

/** これより短い音の途切れは、話し続けているとみなす */
export const PAUSE_MS = 700;

/** 返事 1 つの時刻（ミリ秒） */
export interface ReplyTiming {
  id: number;
  soundAt?: number;
  textAt?: number;
  shownAt?: number;
  endedAt?: number;
  face?: Face;
  /** 相手の割り込みか、電話を切ったことで、途中で終わった */
  cut?: boolean;
}

export const isMissed = ({ endedAt, shownAt, cut }: ReplyTiming) =>
  endedAt !== undefined && shownAt === undefined && !cut;
