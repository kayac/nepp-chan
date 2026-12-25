import { useCallback, useEffect, useRef, useState } from "react";
import type { Motion } from "~/lib/live2d/createRig";
import { EMOTION_ACTS, type Face, onceSeconds } from "./emotionMotions";

export const useEmotion = () => {
  const [motion, setMotion] = useState<Motion | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stop = useCallback(() => {
    clearTimeout(timer.current);
    setMotion(null);
  }, []);

  const express = useCallback(
    (face: Face) => {
      stop();
      const act = EMOTION_ACTS[face];
      if (!act) return;
      setMotion({ id: act.motion, repeat: act.whileTalking });
      if (!act.whileTalking)
        timer.current = setTimeout(stop, onceSeconds(act.motion) * 1000);
    },
    [stop],
  );

  useEffect(() => () => clearTimeout(timer.current), []);

  return { motion, express, stop };
};
