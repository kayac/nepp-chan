import { cn } from "@nepp-chan/shared/lib/class-merge";
import type { CSSProperties, ReactNode } from "react";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import type { CallState } from "../callState";
import type { CallTheme } from "../callTheme";
import { CallButton } from "./CallButton";
import { CallHeader } from "./CallHeader";
import { Portrait } from "./Portrait";
import { chinOf, FACE_ROW, type ScreenShape } from "./stageLayout";

interface Props {
  theme: CallTheme;
  state: CallState;
  shape: ScreenShape;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze: Gaze;
  onCall: () => void;
  onHangUp: () => void;
  balloons: ReactNode;
  sideButton: ReactNode;
}

const BELOW_FACE =
  "row-start-3 mt-[calc((var(--chin)-var(--face-row))*var(--portrait))] mb-2 max-w-xl";

const BALLOON_AREAS: Record<ScreenShape, string> = {
  landscape:
    "col-span-3 row-start-3 mt-3 -mr-4 -mb-3 ml-3 w-full max-w-70 self-stretch justify-self-center",
  small: `${BELOW_FACE} w-[calc(100%-1.25rem)]`,
  medium: `${BELOW_FACE} w-[calc(100%-1.25rem)]`,
  large: `${BELOW_FACE} w-[calc(100%-1.5rem)]`,
  wide: "row-span-full mb-2 h-[80cqh] w-[calc(100%-1.5rem)] max-w-[calc(var(--portrait)+41rem)] self-end",
};

export const CallScreen = ({
  theme,
  state,
  shape,
  gesture,
  voice,
  gaze,
  onCall,
  onHangUp,
  balloons,
  sideButton,
}: Props) => {
  const landscape = shape === "landscape";

  return (
    <main
      data-call-theme={theme.id}
      className={cn(
        "relative isolate h-full overflow-hidden pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-(--call-ink)",
        landscape
          ? "@container-size grid grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center"
          : "flex flex-col items-center",
      )}
    >
      <div
        aria-hidden="true"
        className="absolute inset-0 isolate -z-10 bg-(image:--call-backdrop) bg-(--call-ground)"
      >
        {theme.id === "usual" && (
          <div className="size-full bg-[url(/bg-winter.png)] bg-cover bg-bottom opacity-70 brightness-[.56] contrast-500 mix-blend-soft-light" />
        )}
      </div>
      <CallHeader
        state={state}
        className={cn(landscape && "col-start-2 row-start-2")}
      />
      <div
        className={
          landscape
            ? "contents [--portrait:min(40cqw,100cqh/1.35)]"
            : "@container-size grid w-full flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] justify-items-center [--portrait:min(80cqw,(100cqh-3.875rem)/1.3,28rem)]"
        }
        style={
          {
            "--chin": chinOf(gesture, shape),
            "--face-row": FACE_ROW,
          } as CSSProperties
        }
      >
        <div
          className={cn(
            "h-[calc(var(--face-row)*var(--portrait))] w-(--portrait)",
            landscape ? "col-start-4 row-span-full" : "col-start-1 row-start-2",
          )}
        >
          <Portrait
            theme={theme}
            state={state}
            gesture={gesture}
            voice={voice}
            gaze={gaze}
          />
        </div>
        <div
          className={cn(
            "pointer-events-none relative col-start-1",
            BALLOON_AREAS[shape],
          )}
        >
          {balloons}
        </div>
      </div>
      <div
        className={cn(
          "flex flex-col items-center gap-2",
          sideButton && "relative",
          landscape && "col-start-6 row-span-full",
        )}
      >
        <CallButton state={state} onCall={onCall} onHangUp={onHangUp} />
        {sideButton && (
          <div
            className={cn(
              "absolute",
              landscape ? "top-full mt-3" : "top-3 left-full ml-3",
            )}
          >
            {sideButton}
          </div>
        )}
      </div>
    </main>
  );
};
