import { useMemo } from "react";
import { useElevenSession } from "../useElevenSession";
import type { CallEvents, CallLine } from "./callLine";

/** 本物の会話。dial を呼ぶと ElevenLabs につながり、料金がかかる */
export const useElevenLine = (events: CallEvents): CallLine => {
  const { start, stop, getOutputByteFrequencyData } = useElevenSession({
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
