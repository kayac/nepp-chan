import { useEffect, useState } from "react";
import { type CallState, isBeforeConnection, isConnected } from "../callState";

export const formatCallDuration = (totalSeconds: number) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const clock = `${pad(minutes)}:${pad(totalSeconds % 60)}`;
  return hours > 0 ? `${hours}:${clock}` : clock;
};

export const useCallDuration = (state: CallState) => {
  const [seconds, setSeconds] = useState(0);
  const connected = isConnected(state);
  const waiting = isBeforeConnection(state);

  useEffect(() => {
    if (waiting) setSeconds(0);
  }, [waiting]);

  useEffect(() => {
    if (!connected) return;
    const startedAt = Date.now();
    const update = () =>
      setSeconds(Math.floor((Date.now() - startedAt) / 1000));
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [connected]);

  return seconds;
};
