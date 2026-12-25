import { cn } from "@nepp-chan/shared/lib/class-merge";
import type { CSSProperties, ReactNode } from "react";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import { CALL_VIEWS, type CallState } from "../callState";
import { CallButton } from "../screen/CallButton";
import { CallHeader } from "../screen/CallHeader";
import { newyearChinOf, type ScreenShape } from "../screen/stageLayout";
import { NewyearPortrait } from "./NewyearPortrait";

interface Props {
  state: CallState;
  shape: ScreenShape;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze: Gaze;
  onCall: () => void;
  onHangUp: () => void;
  balloons: ReactNode;
}

type Layout = "call" | "callSideways";

const PAGES: Record<Layout, string> = {
  call: "w-[min(100cqw,48cqh,480px)] pb-[7.8cqh] [--portrait:96.56cqw]",
  callSideways:
    "grid h-full w-full grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] [--portrait:min(40cqw,78cqh)]",
};

const PORTRAIT_PLACES: Record<Layout, string> = {
  call: "mt-[10cqw]",
  callSideways: "col-start-4 row-span-full",
};

export const NewyearScreen = ({
  state,
  shape,
  gesture,
  voice,
  gaze,
  onCall,
  onHangUp,
  balloons,
}: Props) => {
  const sideways = shape === "landscape";
  const layout = sideways ? "callSideways" : "call";

  return (
    <main
      data-call-theme="newyear"
      className="@container-size h-full overflow-x-hidden overflow-y-auto bg-(--paper-0) font-(family-name:--font-display) text-(--call-ink) [font-feature-settings:normal]"
    >
      <div
        className={cn(
          "grid min-h-full place-items-center pt-[max(2rem,env(safe-area-inset-top))] pb-[max(.5rem,env(safe-area-inset-bottom))]",
          sideways && "h-full",
        )}
      >
        <div
          className={cn("@container flex flex-col items-center", PAGES[layout])}
        >
          <CallHeader
            state={state}
            className={cn(
              "gap-0.5 leading-[1.32] tracking-[.04em] [--fs-3xl:clamp(20px,6.8cqw,33px)] [--fs-md:clamp(14px,4cqw,19px)] [--fs-xl:clamp(16px,4.8cqw,23px)] [&>p:last-child]:[font-family:system-ui] [&>p:last-child]:font-medium [&>p:last-child]:tracking-normal",
              sideways && "col-start-2 row-start-2",
            )}
          />
          <div
            className={cn(
              "relative w-(--portrait) shrink-0",
              PORTRAIT_PLACES[layout],
            )}
          >
            <NewyearPortrait
              motion={gesture ?? CALL_VIEWS[state].motion}
              talking={state === "speaking"}
              voice={voice}
              gaze={gaze}
              label={"ねっぷちゃん"}
            />
          </div>
          <div
            style={{ "--chin": newyearChinOf(gesture, shape) } as CSSProperties}
            className={cn(
              "pointer-events-none relative",
              sideways
                ? "col-span-3 col-start-1 row-start-3 mt-3 -mr-4 mb-3 ml-3 w-full max-w-70 self-stretch justify-self-center"
                : "h-[19.7cqw] w-full",
            )}
          >
            <div
              className={cn(
                sideways
                  ? "size-full"
                  : "absolute bottom-2 left-1/2 h-[calc((1-var(--chin))*var(--portrait)+19.7cqw-.5rem)] w-[min(100vw-1.25rem,36rem)] -translate-x-1/2",
              )}
            >
              {balloons}
            </div>
          </div>
          <div
            className={cn(
              "flex flex-col items-center gap-2 [--fs-base:clamp(15px,4.8cqw,23px)] [&>button]:size-[clamp(56px,18.3cqw,88px)] [&>button]:border-2 [&>button]:border-white",
              sideways && "col-start-6 row-span-full",
            )}
          >
            <CallButton state={state} onCall={onCall} onHangUp={onHangUp} />
          </div>
        </div>
      </div>
    </main>
  );
};
