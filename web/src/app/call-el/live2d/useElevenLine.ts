import { useMemo } from "react";
import { useElevenConversation } from "../useElevenConversation";
import type { CallEvents, CallLine } from "./callLine";

/** 本物の会話。dial を呼ぶと ElevenLabs につながり、料金がかかる */
export const useElevenLine = (events: CallEvents): CallLine => {
  const { start, stop, getOutputByteFrequencyData } = useElevenConversation({
    ...events,
    onDisconnect: (details) => {
      if (details.reason !== "user") events.onDisconnect(details);
    },
  });

  const output = useMemo(
    () => ({ getOutputByteFrequencyData }),
    [getOutputByteFrequencyData],
  );

  return { output, dial: start, hangUp: stop };
};
