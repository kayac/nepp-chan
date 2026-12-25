import { useState } from "react";
import { Conversation } from "../Conversation";
import { TRIAL_HIDE, TRIAL_ROW } from "../trialStyles";
import { useCall } from "../useCall";
import {
  answerFromScript,
  REPLAY_LABELS,
  REPLAY_SCRIPTS,
  type ReplayId,
} from "./replayScripts";
import { TrialChoice } from "./TrialChoice";
import { useReplayLine } from "./useReplayLine";

export const ReplayCall = () => {
  const [id, setId] = useState<ReplayId>("everyday");
  const [panelVisible, setPanelVisible] = useState(true);
  const script = REPLAY_SCRIPTS[id];
  const call = useCall(answerFromScript(script));
  const line = useReplayLine(call.events, script);

  const pick = (next: ReplayId) => {
    call.end();
    setId(next);
  };

  return (
    <>
      {panelVisible && (
        <div className={TRIAL_ROW}>
          <fieldset className="contents">
            <legend className="sr-only">作り物の会話の台本</legend>
            <TrialChoice labels={REPLAY_LABELS} value={id} onChange={pick} />
          </fieldset>
          <p className="w-full text-center">
            作り物の会話です。声は合成で、外部にはつながりません
          </p>
          <button
            type="button"
            onClick={() => setPanelVisible(false)}
            className={TRIAL_HIDE}
          >
            隠す
          </button>
        </div>
      )}
      <Conversation call={call} line={line} />
    </>
  );
};
