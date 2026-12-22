import { cn } from "@nepp-chan/shared/lib/class-merge";
import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import type { Character } from "~/lib/live2d/character";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import { CALL_VIEWS, type CallState } from "./callState";
import {
  CANVAS_BOX,
  CIRCLE_IN_CANVAS,
  cameraFor,
  FRONT_RIM_CLIP_PATH,
  popOutClipPath,
} from "./stageLayout";

interface Props {
  character: Character;
  state: CallState;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze?: Gaze;
  className: string;
}

const CANVAS_STYLE = { ...CANVAS_BOX, clipPath: popOutClipPath() };
const RIM = "absolute inset-0 rounded-full border-4 border-(--paper-0)";

export const Portrait = ({
  character,
  state,
  gesture,
  voice,
  gaze,
  className,
}: Props) => (
  <div className={cn("relative aspect-square", className)}>
    {state === "speaking" &&
      ["0s", "-1.2s"].map((animationDelay) => (
        <span
          key={animationDelay}
          className="absolute inset-0 animate-call-ring rounded-full bg-(--teal-300)/30 motion-reduce:hidden"
          style={{ animationDelay }}
        />
      ))}
    <div
      className={cn(
        RIM,
        "bg-linear-to-b from-(--teal-50) to-(--teal-200) shadow-(--shadow-float-lg)",
      )}
    />
    <div className="pointer-events-none absolute" style={CANVAS_STYLE}>
      <Live2DCanvas
        character={character}
        motion={gesture ?? CALL_VIEWS[state].motion}
        talking={state === "speaking"}
        voice={voice}
        gaze={gaze}
        label="ねっぷちゃん"
        cameraFor={cameraFor}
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
    <div className={RIM} style={{ clipPath: FRONT_RIM_CLIP_PATH }} />
  </div>
);
