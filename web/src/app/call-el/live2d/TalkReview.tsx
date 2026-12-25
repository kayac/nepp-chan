import { cn } from "@nepp-chan/shared/lib/class-merge";
import { Dialog } from "~/components/ui/Dialog";
import { ModalHeader } from "~/components/ui/ModalHeader";
import { formatClock } from "~/lib/format";
import { TalkBubble } from "./balloons/TalkBubble";
import { reviewTagsOf, type TalkLine } from "./talkLines";

interface Props {
  lines: TalkLine[];
  onClose: () => void;
}

export const TalkReview = ({ lines, onClose }: Props) => (
  <Dialog onClose={onClose} className="w-full max-w-xl px-3">
    <div className="flex max-h-[85dvh] flex-col rounded-2xl bg-(--paper-50) text-(--fg-1)">
      <ModalHeader
        title="会話のふりかえり"
        description="かけ直すか、画面を読み直すと消えます"
        onClose={onClose}
        className="border-b border-(--paper-200) p-4"
      />
      <ol className="flex flex-col gap-5 overflow-y-auto p-4 pb-6">
        {lines.map((line) => (
          <li
            key={line.id}
            className={cn(
              "flex items-center gap-2",
              line.from === "caller" && "flex-row-reverse",
            )}
          >
            <TalkBubble from={line.from} tags={reviewTagsOf(line)}>
              <span className="sr-only">
                {line.from === "caller" ? "あなた" : "ねっぷちゃん"}
              </span>
              {line.text}
            </TalkBubble>
            <time className="shrink-0 text-(length:--fs-xs) text-(--fg-3) tabular-nums">
              {formatClock(line.clock)}
            </time>
          </li>
        ))}
      </ol>
    </div>
  </Dialog>
);
