import { useMemo, useRef } from "react";
import { useElevenSession } from "../useElevenSession";
import type { CallEvents, CallLine } from "./callLine";
import { currentCallTheme, type OpeningContext } from "./callTheme";

export const useElevenLine = (events: CallEvents): CallLine => {
  const context = useRef<OpeningContext>(undefined);

  const tell = (text?: string) => {
    if (!text) return;
    try {
      sendContextualUpdate(text);
    } catch (e) {
      console.error(e);
    }
  };

  const tellOnConnect = () => {
    context.current = currentCallTheme().openingContext();
    tell(context.current?.onConnect);
  };

  const tellAfterGreeting: CallEvents["onMessage"] = ({ role, message }) => {
    if (role !== "agent" || !context.current?.isGreeting(message)) return;
    tell(context.current.afterGreeting);
    context.current = undefined;
  };

  const { start, stop, sendContextualUpdate, getOutputByteFrequencyData } =
    useElevenSession({
      ...events,
      onConnect: () => {
        tellOnConnect();
        events.onConnect();
      },
      onMessage: (event) => {
        tellAfterGreeting(event);
        events.onMessage(event);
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
