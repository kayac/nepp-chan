import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import { NEPPCHAN_NEWYEAR } from "~/lib/live2d/character";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import {
  CANVAS_BOX,
  CIRCLE_IN_CANVAS,
  newyearCameraFor,
  popOutClipPath,
} from "../screen/stageLayout";
import { ART, ART_STYLE, frontArtClipPath, type Reach } from "./artFrame";
import { RibbonEnd } from "./RibbonEnd";

interface Props {
  motion: Motion;
  talking: boolean;
  voice: VoiceSource | null;
  gaze: Gaze;
  label: string;
  reach: Reach;
}

const OVERFLOW_UNTIL = 0.15;
const UNDER_RIBBON = 0.955;
const CANVAS_STYLE = {
  ...CANVAS_BOX,
  clipPath: popOutClipPath(OVERFLOW_UNTIL, UNDER_RIBBON),
};
const FRONT_RIBBON_STYLE = {
  ...ART_STYLE,
  clipPath: frontArtClipPath(OVERFLOW_UNTIL, UNDER_RIBBON),
};
const RIBBON = {
  ...ART,
  src: "/newyear/ribbon.svg",
  className: "absolute h-auto max-w-none",
};

export const NewyearPortrait = ({
  motion,
  talking,
  voice,
  gaze,
  label,
  reach,
}: Props) => (
  <div className="relative aspect-square">
    <div className="absolute inset-[2.2%] rounded-full bg-[url(/newyear/village.webp)] bg-size-[104.6%] bg-center" />
    <img {...RIBBON} alt="" style={ART_STYLE} />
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
    <RibbonEnd side="left" reach={reach.left} />
    <img {...RIBBON} alt="" style={FRONT_RIBBON_STYLE} />
    <RibbonEnd side="right" reach={reach.right} />
  </div>
);
