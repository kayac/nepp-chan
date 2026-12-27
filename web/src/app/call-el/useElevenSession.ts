import { useConversation } from "@elevenlabs/react";
import { useRef } from "react";
import { fetchSignedUrl } from "./api";

type Events = Pick<
  NonNullable<Parameters<typeof useConversation>[0]>,
  | "onConnect"
  | "onModeChange"
  | "onMessage"
  | "onInterruption"
  | "onAgentResponseCorrection"
  | "onDisconnect"
  | "onError"
>;

export const useElevenSession = (events: Events) => {
  const attempt = useRef(0);
  const live = useRef(0);

  const whileLive =
    <Args extends unknown[]>(handler?: (...args: Args) => void) =>
    (...args: Args) => {
      if (live.current === attempt.current) handler?.(...args);
    };

  const {
    startSession,
    endSession,
    sendContextualUpdate,
    status,
    mode,
    getOutputByteFrequencyData,
  } = useConversation({
    onConnect: whileLive(events.onConnect),
    onModeChange: whileLive(events.onModeChange),
    onMessage: whileLive(events.onMessage),
    onInterruption: whileLive(events.onInterruption),
    onAgentResponseCorrection: whileLive(events.onAgentResponseCorrection),
    onDisconnect: whileLive(events.onDisconnect),
    onError: whileLive(events.onError),
  });

  const start = async () => {
    attempt.current++;
    const started = attempt.current;
    try {
      const signedUrl = await fetchSignedUrl();
      if (started !== attempt.current) return;
      live.current = started;
      startSession({ signedUrl, connectionType: "websocket" });
    } catch (e) {
      if (started !== attempt.current) return;
      events.onError?.(
        e instanceof Error ? e.message : "会話を開始できませんでした",
      );
    }
  };

  const stop = () => {
    attempt.current++;
    endSession();
  };

  return {
    status,
    mode,
    start,
    stop,
    sendContextualUpdate,
    getOutputByteFrequencyData,
  };
};
