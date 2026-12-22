import { type RefObject, useCallback, useLayoutEffect, useState } from "react";
import type { LimitDuring } from "./balloons";

// TalkBubble と TalkBalloons の寸法。文字 15px、1 行 21.75px、余白と枠は横 30px・縦 18px（上の 4px は、はみ出しても字が欠けない）、列のすき間 8px
const LETTER = 15;
const ROW = 21.75;
const SIDES = 30;
const ENDS = 14;
const MAX_WIDTH = 280;
const COLUMN_GAP = 8;
const MAX_ROWS = 3;
const MAX_ROWS_LATEST_ONLY = 4;
/** 行の頭に置けない記号は、前の文字ごと次の行に送られる */
const SPARE_LETTERS = 1;

interface Band {
  width: number;
  height: number;
}

export const lettersIn = ({ width, height }: Band, latestOnly: boolean) => {
  const column = latestOnly ? (width - COLUMN_GAP) / 2 : width;
  const letters =
    Math.floor((Math.min(column, MAX_WIDTH) - SIDES) / LETTER) - SPARE_LETTERS;
  const rows = Math.min(
    Math.floor((height - ENDS) / ROW),
    latestOnly ? MAX_ROWS_LATEST_ONLY : MAX_ROWS,
  );
  return Math.max(letters, 1) * Math.max(rows, 1);
};

/** 顔が沈むと帯が低くなるので、入る文字数は話の途中でも変わる。いつ変わったかごと覚えておく */
export const useBalloonLimit = (
  list: RefObject<HTMLElement | null>,
  latestOnly: boolean,
): LimitDuring => {
  const [changes, setChanges] = useState<{ at: number; limit: number }[]>([]);

  useLayoutEffect(() => {
    if (!list.current) return;
    let width = 0;
    let history: { at: number; limit: number }[] = [];
    const observer = new ResizeObserver(([{ contentRect }]) => {
      // 画面を回したり並べ方が替わったりしたら、もう出した文も、いまの幅で分け直す
      if (contentRect.width !== width) history = [];
      width = contentRect.width;
      const limit = lettersIn(contentRect, latestOnly);
      if (history.at(-1)?.limit === limit) return;
      const at = history.length > 0 ? performance.now() : 0;
      history = [...history, { at, limit }];
      setChanges(history);
    });
    observer.observe(list.current);
    return () => observer.disconnect();
  }, [list, latestOnly]);

  return useCallback(
    (from, until) =>
      Math.min(
        ...changes
          .filter(
            ({ at }, i) =>
              at < until &&
              (changes[i + 1]?.at ?? Number.POSITIVE_INFINITY) > from,
          )
          .map(({ limit }) => limit),
      ),
    [changes],
  );
};
