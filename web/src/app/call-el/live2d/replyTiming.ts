import type { Face } from "./emotionMotions";

/** これより短い音の途切れは、話し続けているとみなす */
export const PAUSE_MS = 700;

export interface ReplyTiming {
  id: number;
  soundAt?: number;
  textAt?: number;
  shownAt?: number;
  endedAt?: number;
  face?: Face;
  cut?: boolean;
}

export const isMissed = ({ endedAt, shownAt, cut }: ReplyTiming) =>
  endedAt !== undefined && shownAt === undefined && !cut;
