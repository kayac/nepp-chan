import { useMemo, useRef, useState } from "react";
import { voiceFromOutput } from "~/lib/live2d/outputVoice";
import { TalkBalloons } from "./balloons/TalkBalloons";
import type { CallLine } from "./callLine";
import { currentCallTheme } from "./callTheme";
import { NewyearScreen } from "./newyear/NewyearScreen";
import { CallScreen } from "./screen/CallScreen";
import { isCompact } from "./screen/stageLayout";
import { useScreenShape } from "./screen/useScreenShape";
import { TalkReview } from "./TalkReview";
import { TRIAL_ROW } from "./trialStyles";
import type { useCall } from "./useCall";

interface Props {
  call: ReturnType<typeof useCall>;
  line: CallLine;
}

export const Conversation = ({ call, line }: Props) => {
  const theme = currentCallTheme();
  const area = useRef<HTMLDivElement>(null);
  const shape = useScreenShape(area);
  const [reviewing, setReviewing] = useState(false);
  const voice = useMemo(() => voiceFromOutput(line.output), [line.output]);
  const worded = call.lines.filter(({ text }) => text);
  const screen = {
    state: call.state,
    shape,
    gesture: call.motion,
    voice,
    gaze: call.answering ? ("thinking" as const) : ("front" as const),
    onCall: () => call.begin(line),
    onHangUp: call.end,
    balloons: <TalkBalloons lines={call.lines} compact={isCompact(shape)} />,
  };

  return (
    <>
      {call.error && (
        <p role="alert" className={TRIAL_ROW}>
          {call.error}
        </p>
      )}
      <div ref={area} className="min-h-0 flex-1 touch-pinch-zoom select-none">
        {theme.id === "newyear" ? (
          <NewyearScreen {...screen} onBack={call.reset} />
        ) : (
          <CallScreen
            {...screen}
            character={theme.character}
            sideButton={
              call.state === "ended" &&
              worded.length > 0 && (
                <button
                  type="button"
                  onClick={() => setReviewing(true)}
                  className="rounded-full border border-(--paper-0)/60 bg-(--teal-900)/60 px-4 py-2.5 text-(length:--fs-base) font-bold whitespace-nowrap focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--paper-0)"
                >
                  ふりかえる
                </button>
              )
            }
          />
        )}
      </div>
      {reviewing && (
        <TalkReview lines={worded} onClose={() => setReviewing(false)} />
      )}
    </>
  );
};
