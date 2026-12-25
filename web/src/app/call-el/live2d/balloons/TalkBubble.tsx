import { SpeechBubble } from "@nepp-chan/shared/components/SpeechBubble";
import { cn } from "@nepp-chan/shared/lib/class-merge";
import type { ReactNode } from "react";
import type { TalkLine } from "../talkLines";

interface Props {
  from: TalkLine["from"];
  tags: string[];
  className?: string;
  children: ReactNode;
}

export const TalkBubble = ({ from, tags, className, children }: Props) => (
  <SpeechBubble
    variant={from === "caller" ? "user" : "assistant"}
    className={cn(
      "px-3.5 py-2 text-(length:--fs-base) leading-(--lh-snug)",
      from === "caller" &&
        "border-(--teal-200) bg-(--teal-100) text-(--fg-1) shadow-(--shadow-float-sm)",
      className,
    )}
  >
    {children}
    {tags.length > 0 && (
      <span className="absolute -bottom-2.5 left-3 flex min-w-[calc(100%-1.5rem)] justify-end gap-1">
        {tags.map((tag) => (
          <span
            key={tag}
            className="rounded-full bg-(--teal-700) px-2 ring-1 ring-(--paper-0) text-(length:--fs-xs) whitespace-nowrap text-(--paper-0)"
          >
            {tag}
          </span>
        ))}
      </span>
    )}
  </SpeechBubble>
);
