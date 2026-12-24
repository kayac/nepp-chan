import { cn } from "@nepp-chan/shared/lib/class-merge";
import { useRef } from "react";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";
import { endTagsOf, faceTagsOf, type TalkLine } from "../talkLines";
import type { Balloon, Stage } from "./balloons";
import { TalkBubble } from "./TalkBubble";
import { useBalloonLimit } from "./useBalloonLimit";
import { useBalloons } from "./useBalloons";
import { useSlideUp } from "./useSlideUp";

interface Props {
  lines: TalkLine[];
  compact: boolean;
}

const STAGE_MOTIONS: Record<Stage, string> = {
  shown: "animate-balloon-in",
  leaving: "animate-balloon-out",
  gone: "invisible",
};

const tagsOf = (
  { line, first, last }: Balloon,
  latestOnly: boolean,
  compact: boolean,
) => {
  const endTags = last ? endTagsOf(line) : [];
  if (compact && endTags.length > 0) return endTags;
  return [...endTags, ...(first || latestOnly ? faceTagsOf(line) : [])];
};

export const TalkBalloons = ({ lines, compact }: Props) => {
  const reducedMotion = usePrefersReducedMotion();
  const latestOnly = reducedMotion || compact;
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
            tags={tagsOf(balloon, latestOnly, compact)}
            className={cn("max-w-70 break-all", STAGE_MOTIONS[stage])}
          >
            {balloon.words ?? "・・・"}
          </TalkBubble>
        </li>
      ))}
    </ol>
  );
};
