import { cn } from "@nepp-chan/shared/lib/class-merge";
import { CALL_VIEWS, type CallState, isBeforeConnection } from "../callState";
import { formatCallDuration, useCallDuration } from "./useCallDuration";

interface Props {
  state: CallState;
  className?: string;
}

export const CallHeader = ({ state, className }: Props) => {
  const seconds = useCallDuration(state);

  return (
    <header
      className={cn("flex flex-col items-center gap-1 text-center", className)}
    >
      <h1 className="font-(family-name:--font-display) text-(length:--fs-3xl) leading-(--lh-tight) font-bold">
        ねっぷちゃん
      </h1>
      <p role="status" className="text-(length:--fs-md) text-(--call-ink-soft)">
        {CALL_VIEWS[state].statusText}
      </p>
      <p
        className={cn(
          "text-(length:--fs-xl) tabular-nums",
          isBeforeConnection(state) && "invisible",
        )}
      >
        <span className="sr-only">通話時間 </span>
        {formatCallDuration(seconds)}
      </p>
    </header>
  );
};
