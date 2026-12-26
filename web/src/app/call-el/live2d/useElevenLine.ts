import { useMemo } from "react";
import { useElevenSession } from "../useElevenSession";
import type { CallEvents, CallLine } from "./callLine";
import { currentCallTheme } from "./callTheme";

export const useElevenLine = (events: CallEvents): CallLine => {
  const sendOpeningContext = () => {
    try {
      const context = currentCallTheme().openingContext();
      if (context) sendContextualUpdate(context);
    } catch (e) {
      console.error(e);
    }
  };

  const { start, stop, sendContextualUpdate, getOutputByteFrequencyData } =
    useElevenSession({
      ...events,
      onConnect: () => {
        sendOpeningContext();
        events.onConnect();
      },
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
