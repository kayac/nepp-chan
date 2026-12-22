import type { Role } from "@elevenlabs/react";
import { useRef, useState } from "react";
import { useElevenSession } from "./useElevenSession";

export type TranscriptLine = { id: number; role: Role; text: string };

export const useElevenConversation = () => {
  const [lines, setLines] = useState<TranscriptLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(0);
  const {
    start: connect,
    stop,
    status,
    mode,
  } = useElevenSession({
    onMessage: ({ role, message }) =>
      setLines((prev) => [
        ...prev,
        { id: nextId.current++, role, text: message },
      ]),
    onError: (message) => setError(message),
  });

  const start = async () => {
    setError(null);
    setLines([]);
    await connect();
  };

  return { status, mode, error, lines, start, stop };
};
