import { type Role, useConversation } from "@elevenlabs/react";
import { useRef, useState } from "react";
import { fetchSignedUrl } from "./api";

type Options = Pick<
  NonNullable<Parameters<typeof useConversation>[0]>,
  | "onConnect"
  | "onModeChange"
  | "onMessage"
  | "onInterruption"
  | "onAgentResponseCorrection"
  | "onDisconnect"
  | "onError"
>;

export type TranscriptLine = { id: number; role: Role; text: string };

export const useElevenConversation = (events: Options = {}) => {
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(0);
  const attempt = useRef(0);
  const live = useRef(0);

  // 切ったあとにつながった古い通話の知らせは、次の startSession まで SDK から届き続ける
  const whileLive =
    <Args extends unknown[]>(handler?: (...args: Args) => void) =>
    (...args: Args) => {
      if (live.current === attempt.current) handler?.(...args);
    };

  const { startSession, endSession, status, mode, getOutputByteFrequencyData } =
    useConversation({
      onConnect: whileLive(events.onConnect),
      onModeChange: whileLive(events.onModeChange),
      onInterruption: whileLive(events.onInterruption),
      onAgentResponseCorrection: whileLive(events.onAgentResponseCorrection),
      onDisconnect: whileLive(events.onDisconnect),
      onMessage: whileLive<Parameters<NonNullable<Options["onMessage"]>>>(
        (event) => {
          const { role, message } = event;
          setLines((prev) => [
            ...prev,
            { id: nextId.current++, role, text: message },
          ]);
          events.onMessage?.(event);
        },
      ),
      onError: whileLive<Parameters<NonNullable<Options["onError"]>>>(
        (message, context) => {
          setError(message);
          events.onError?.(message, context);
        },
      ),
    });

  const start = async () => {
    attempt.current++;
    const started = attempt.current;
    setError(null);
    setLines([]);
    try {
      const signedUrl = await fetchSignedUrl();
      if (started !== attempt.current) return;
      live.current = started;
      startSession({ signedUrl, connectionType: "websocket" });
    } catch (e) {
      if (started !== attempt.current) return;
      const message =
        e instanceof Error ? e.message : "会話を開始できませんでした";
      setError(message);
      events.onError?.(message);
    }
  };

  /** URL を待つあいだに呼ばれたら、つながずに終える */
  const stop = () => {
    attempt.current++;
    endSession();
  };

  return {
    status,
    mode,
    error,
    lines,
    start,
    stop,
    getOutputByteFrequencyData,
  };
};
