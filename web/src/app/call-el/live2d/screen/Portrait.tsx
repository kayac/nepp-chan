import { cn } from "@nepp-chan/shared/lib/class-merge";
import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import { CALL_VIEWS, type CallState } from "../callState";
import type { CallTheme } from "../callTheme";
import { NewyearWindow } from "./NewyearWindow";
import {
  CANVAS_BOX,
  CIRCLE_IN_CANVAS,
  FRONT_RIM_CLIP_PATH,
  popOutClipPath,
} from "./stageLayout";

interface Props {
  theme: CallTheme;
  state: CallState;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze: Gaze;
}

const CANVAS_STYLE = { ...CANVAS_BOX, clipPath: popOutClipPath() };
const NEWYEAR_CANVAS_STYLE = { ...CANVAS_BOX, clipPath: popOutClipPath(0) };
const RIM = "absolute inset-0 rounded-full border-4 border-(--paper-0)";

export const Portrait = ({ theme, state, gesture, voice, gaze }: Props) => {
  const newyear = theme.id === "newyear";

  return (
    <div className="relative aspect-square">
      {state === "speaking" &&
        ["0s", "-1.2s"].map((animationDelay) => (
          <span
            key={animationDelay}
            className="absolute inset-0 animate-call-ring rounded-full bg-(--call-ring)/30 motion-reduce:hidden"
            style={{ animationDelay }}
          />
        ))}
      {newyear ? (
        <NewyearWindow />
      ) : (
        <div
          className={cn(
            RIM,
            "bg-linear-to-b from-(--teal-50) to-(--teal-200) shadow-(--shadow-float-lg)",
          )}
        />
      )}
      <div
        className="pointer-events-none absolute"
        style={newyear ? NEWYEAR_CANVAS_STYLE : CANVAS_STYLE}
      >
        <Live2DCanvas
          character={theme.character}
          motion={gesture ?? CALL_VIEWS[state].motion}
          talking={state === "speaking"}
          voice={voice}
          gaze={gaze}
          label="ねっぷちゃん"
          cameraFor={theme.cameraFor}
          fallback={
            <p
              role="alert"
              style={CIRCLE_IN_CANVAS}
              className="absolute grid place-items-center p-8 text-center text-(length:--fs-base) text-(--fg-1)"
            >
              ねっぷちゃんを表示できませんでした。ページを読み込み直してください。
            </p>
          }
          className="size-full"
        />
      </div>
      {!newyear && (
        <div className={RIM} style={{ clipPath: FRONT_RIM_CLIP_PATH }} />
      )}
    </div>
  );
};
