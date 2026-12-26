import { PhoneIcon } from "@heroicons/react/24/solid";
import { cn } from "@nepp-chan/shared/lib/class-merge";
import { CALL_VIEWS, type CallState, canHangUp } from "../callState";

interface Props {
  state: CallState;
  onCall: () => void;
  onHangUp: () => void;
}

export const CallButton = ({ state, onCall, onHangUp }: Props) => {
  const { buttonLabel } = CALL_VIEWS[state];
  const hangUp = canHangUp(state);

  return (
    <>
      <button
        type="button"
        aria-label={buttonLabel}
        onClick={hangUp ? onHangUp : onCall}
        className={cn(
          "grid size-18 place-items-center rounded-full shadow-(--shadow-float-md) transition-transform active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--call-ink)",
          hangUp
            ? "bg-(--danger) text-(--call-hang-up-ink)"
            : "bg-(--call-button) text-(--call-button-ink)",
        )}
      >
        <PhoneIcon
          className={cn(
            "size-8 transition-transform duration-300",
            hangUp && "rotate-[135deg]",
          )}
        />
      </button>
      <span aria-hidden="true" className="text-(length:--fs-base) font-bold">
        {buttonLabel}
      </span>
    </>
  );
};
