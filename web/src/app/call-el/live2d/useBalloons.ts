import { useEffect, useMemo, useState } from "react";
import {
  type Balloon,
  balloonsOf,
  type LimitDuring,
  nextChangeAt,
  type Stage,
  stageAt,
} from "./balloons";
import type { TalkLine } from "./talkLines";

const MAX_BALLOONS = 8;
/** 長い通話で、始めのことばまで毎回分け直さない */
const RECENT_LINES = 20;

interface StagedBalloon {
  balloon: Balloon;
  stage: Stage;
}

/**
 * いま浮かべる分。上に残るものがあるあいだは、消えたものも gone のまま返す。
 * 抜くと、上のバルーンが下がってしまう
 */
const rising = (balloons: StagedBalloon[]) => {
  const oldest = balloons.findIndex(({ stage }) => stage !== "gone");
  return oldest < 0 ? [] : balloons.slice(oldest).slice(-MAX_BALLOONS);
};

const latestOfEach = (balloons: StagedBalloon[]) =>
  (["reply", "caller"] as const).flatMap((from) => {
    const latest = balloons.findLast(
      ({ balloon }) => balloon.line.from === from,
    );
    return latest && latest.stage !== "gone" ? [latest] : [];
  });

export const useBalloons = (
  lines: TalkLine[],
  limitDuring: LimitDuring,
  latestOnly: boolean,
) => {
  const [time, setTime] = useState(0);
  const balloons = useMemo(
    () =>
      balloonsOf(
        lines
          .filter((line) => line.from === "caller" || line.spoken)
          .slice(-RECENT_LINES),
        limitDuring,
        latestOnly,
      ),
    [lines, limitDuring, latestOnly],
  );
  // タイマーを待たずに、いま届いたことばを出す
  const reached = Math.max(time, ...lines.slice(-1).map(({ at }) => at));
  const next = nextChangeAt(balloons, reached);

  useEffect(() => {
    if (next === Number.POSITIVE_INFINITY) return;
    // タイマーが少し早く鳴っても、次の時刻まで進める
    const timer = setTimeout(
      () => setTime(Math.max(next, performance.now())),
      next - performance.now(),
    );
    return () => clearTimeout(timer);
  }, [next]);

  const started = balloons.flatMap((balloon) => {
    const stage = stageAt(balloon, reached);
    return stage ? [{ balloon, stage }] : [];
  });
  return latestOnly ? latestOfEach(started) : rising(started);
};
