import { type ReactNode, useMemo, useState } from "react";
import { NEPPCHAN } from "~/lib/live2d/character";
import { voiceFromOutput } from "~/lib/live2d/outputVoice";
import { CallScreen } from "./CallScreen";
import type { CallLine } from "./callLine";
import { TalkBalloons } from "./TalkBalloons";
import { TalkReview } from "./TalkReview";
import { TRIAL_HIDE, TRIAL_ROW } from "./trialStyles";
import type { useCall } from "./useCall";

interface Props {
  call: ReturnType<typeof useCall>;
  line: CallLine;
  children: ReactNode;
}

export const Conversation = ({ call, line, children }: Props) => {
  const [panelVisible, setPanelVisible] = useState(true);
  const [reviewing, setReviewing] = useState(false);
  const voice = useMemo(() => voiceFromOutput(line.output), [line.output]);
  const worded = call.lines.filter(({ text }) => text);

  return (
    <>
      {panelVisible && (
        <div className={TRIAL_ROW}>
          {children}
          <button
            type="button"
            onClick={() => setPanelVisible(false)}
            className={TRIAL_HIDE}
          >
            隠す
          </button>
        </div>
      )}
      {call.error && (
        <p role="alert" className={TRIAL_ROW}>
          {call.error}
        </p>
      )}
      <div className="min-h-0 flex-1 touch-pinch-zoom select-none">
        <CallScreen
          character={NEPPCHAN}
          state={call.state}
          gesture={call.motion}
          voice={voice}
          gaze={call.answering ? "thinking" : "front"}
          onCall={() => call.begin(line)}
          onHangUp={call.end}
          balloons={<TalkBalloons lines={call.lines} />}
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
      </div>
      {reviewing && (
        <TalkReview lines={worded} onClose={() => setReviewing(false)} />
      )}
    </>
  );
};
