import { useMemo } from "react";
import { useElevenSession } from "../useElevenSession";
import type { CallEvents, CallLine } from "./callLine";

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
