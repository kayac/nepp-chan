import { useMemo, useRef } from "react";
import type { CallEvents, CallLine } from "./callLine";
import {
  planReplay,
  type ReplayScript,
  type ReplayStep,
} from "./replayScripts";
import { openReplayVoice, type ReplayVoice } from "./replayVoice";

const SILENCE = new Uint8Array();

/** 作り物の会話。台本の時刻どおりに、本物の SDK と同じ出来事を起こす */
export const useReplayLine = (
  events: CallEvents,
  script: ReplayScript,
): CallLine => {
  const opened = useRef<ReplayVoice | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const output = useMemo(
    () => ({
      getOutputByteFrequencyData: () =>
        opened.current?.getOutputByteFrequencyData() ?? SILENCE,
    }),
    [],
  );

  const hangUp = () => {
    for (const timer of timers.current) clearTimeout(timer);
    timers.current = [];
    opened.current?.close();
    opened.current = null;
  };

  const perform = (step: ReplayStep) => {
    switch (step.type) {
      case "connect":
        events.onConnect();
        break;
      case "caller":
        events.onMessage({ role: "user", message: step.text });
        break;
      case "sound":
        opened.current?.speak(step.text);
        events.onModeChange({ mode: "speaking" });
        break;
      case "quiet":
        events.onModeChange({ mode: "listening" });
        break;
      case "text":
        events.onMessage({ role: "agent", message: step.text });
        break;
      case "interrupt":
        opened.current?.hush();
        events.onInterruption();
        events.onModeChange({ mode: "listening" });
        break;
      case "correct":
        events.onAgentResponseCorrection({
          original_agent_response: step.text,
          corrected_agent_response: step.corrected,
        });
        break;
      case "hangUp":
        events.onDisconnect({ reason: "agent" });
        break;
    }
  };

  const dial = () => {
    opened.current = openReplayVoice();
    timers.current = planReplay(script).map((step) =>
      setTimeout(() => perform(step), step.at),
    );
  };

  return { output, dial, hangUp };
};
