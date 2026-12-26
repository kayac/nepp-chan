import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import { NEPPCHAN_NEWYEAR } from "~/lib/live2d/character";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import {
  CANVAS_BOX,
  CIRCLE_IN_CANVAS,
  frontRimClipPath,
  newyearCameraFor,
  popOutClipPath,
} from "../screen/stageLayout";

interface Props {
  motion: Motion;
  talking: boolean;
  voice: VoiceSource | null;
  gaze: Gaze;
  label: string;
}

const OVERFLOW_UNTIL = 0.15;
const INSIDE_ROPE = 0.985;
const CANVAS_STYLE = {
  ...CANVAS_BOX,
  clipPath: popOutClipPath(OVERFLOW_UNTIL, INSIDE_ROPE),
};
const FRONT_ROPE_STYLE = { clipPath: frontRimClipPath(OVERFLOW_UNTIL) };
const ROPE = "absolute inset-0 size-full max-w-none";

export const NewyearPortrait = ({
  motion,
  talking,
  voice,
  gaze,
  label,
}: Props) => (
  <div className="pointer-events-none relative aspect-square">
    <div className="absolute inset-[1%] rounded-full bg-[url(/newyear/village.webp)] bg-size-[102.04%] bg-center" />
    <img src="/newyear/rope.webp" alt="" className={ROPE} />
    <div className="absolute" style={CANVAS_STYLE}>
      <Live2DCanvas
        character={NEPPCHAN_NEWYEAR}
        motion={motion}
        talking={talking}
        voice={voice}
        gaze={gaze}
        label={label}
        cameraFor={newyearCameraFor}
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
    <img
      src="/newyear/rope.webp"
      alt=""
      className={ROPE}
      style={FRONT_ROPE_STYLE}
    />
  </div>
);
