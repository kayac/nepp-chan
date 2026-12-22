import { cn } from "@nepp-chan/shared/lib/class-merge";
import { useRef } from "react";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";
import type { Balloon, Stage } from "./balloons";
import { TalkBubble } from "./TalkBubble";
import { endTagsOf, faceTagsOf, type TalkLine } from "./talkLines";
import { useBalloonLimit } from "./useBalloonLimit";
import { useBalloons } from "./useBalloons";
import { useSlideUp } from "./useSlideUp";

interface Props {
  lines: TalkLine[];
}

/** 相手の 1 行の下に返事の 3 行が入らない高さ。顔が沈むと帯は低くなるので、話の途中で切り替わらないよう、帯ではなく画面で決める。境目は CallScreen の帯の置き方と合わせる */
const LOW_SCREEN =
  "(max-height: 840px) and (max-width: 1151px), (max-height: 500px)";

const STAGE_MOTIONS: Record<Stage, string> = {
  shown: "animate-balloon-in",
  leaving: "animate-balloon-out",
  gone: "invisible",
};

const tagsOf = (
  { line, first, last }: Balloon,
  latestOnly: boolean,
  lowScreen: boolean,
) => {
  const endTags = last ? endTagsOf(line) : [];
  // 札が 2 つ並ぶと、細い列からはみ出して相手のバルーンに隠れる
  if (lowScreen && endTags.length > 0) return endTags;
  return [...endTags, ...(first || latestOnly ? faceTagsOf(line) : [])];
};

export const TalkBalloons = ({ lines }: Props) => {
  const reducedMotion = usePrefersReducedMotion();
  const lowScreen = useMediaQuery(LOW_SCREEN);
  const latestOnly = reducedMotion || lowScreen;
  const list = useRef<HTMLOListElement>(null);
  const limitDuring = useBalloonLimit(list, latestOnly);
  const balloons = useBalloons(lines, limitDuring, latestOnly);
  useSlideUp(list);

  return (
    <ol
      ref={list}
      aria-label="会話"
      className={cn(
        "size-full overflow-hidden pb-2.5",
        latestOnly
          ? "grid grid-cols-2 content-end items-end gap-2"
          : "flex flex-col justify-end gap-3.5 mask-t-from-88%",
      )}
    >
      {balloons.map(({ balloon, stage }) => (
        <li
          key={balloon.key}
          className={cn(
            "flex shrink-0",
            balloon.line.from === "caller"
              ? "col-start-2 justify-end"
              : "col-start-1",
          )}
        >
          <TalkBubble
            from={balloon.line.from}
            tags={tagsOf(balloon, latestOnly, lowScreen)}
            // 長い英単語が丸ごと次の行へ送られると、見積もった行数に収まらない
            className={cn("max-w-70 break-all", STAGE_MOTIONS[stage])}
          >
            {balloon.words ?? "・・・"}
          </TalkBubble>
        </li>
      ))}
    </ol>
  );
};
