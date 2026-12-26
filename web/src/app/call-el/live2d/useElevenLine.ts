import { useMemo, useRef } from "react";
import { useElevenSession } from "../useElevenSession";
import type { CallEvents, CallLine } from "./callLine";
import { currentCallTheme, type OpeningContext } from "./callTheme";

type Message = Parameters<CallEvents["onMessage"]>[0];

export const useElevenLine = (events: CallEvents): CallLine => {
  const context = useRef<OpeningContext>(undefined);
  const callerHasSpoken = useRef(false);

  const tell = (text?: string) => {
    if (!text) return;
    try {
      sendContextualUpdate(text);
    } catch (e) {
      console.error(e);
    }
  };

  const tellOnConnect = () => {
    callerHasSpoken.current = false;
    context.current = currentCallTheme().openingContext();
    tell(context.current?.onConnect);
  };

  const tellAfterFirstReply = ({ role, message }: Message) => {
    if (!message.trim()) return;
    if (role === "user") {
      callerHasSpoken.current = true;
      return;
    }
    if (!callerHasSpoken.current) return;
    tell(context.current?.afterFirstReply);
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
        tellAfterFirstReply(event);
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
