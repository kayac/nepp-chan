import { cn } from "@nepp-chan/shared/lib/class-merge";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";
import type { Camera, Size } from "~/lib/live2d/camera";
import { type Character, loadParts } from "~/lib/live2d/character";
import type { Expression, Motion, Rig } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";

interface Props {
  character: Character;
  motion: Motion | null;
  expression?: Expression;
  talking: boolean;
  voice: VoiceSource | null;
  gaze?: Gaze;
  label: string;
  cameraFor: (size: Size) => Camera;
  fallback: ReactNode;
  className?: string;
}

export const Live2DCanvas = ({
  character,
  motion,
  expression,
  talking,
  voice,
  gaze,
  label,
  cameraFor,
  fallback,
  className,
}: Props) => {
  const boxRef = useRef<HTMLDivElement>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const container = boxRef.current;
    if (!container) return;
    let disposed = false;
    let created: Rig | null = null;
    setFailed(false);
    Promise.all([loadParts(character), import("~/lib/live2d/createRig")])
      .then(([parts, { createRig }]) =>
        disposed ? null : createRig({ container, parts, cameraFor }),
      )
      .then((made) => {
        if (!made) return;
        if (disposed) return made.destroy();
        created = made;
        setRig(made);
      })
      .catch((error) => {
        if (disposed) return;
        console.error(error);
        setFailed(true);
      });
    return () => {
      disposed = true;
      created?.destroy();
      setRig(null);
    };
  }, [character, cameraFor]);

  useEffect(() => {
    rig?.setVoice(voice);
  }, [rig, voice]);

  useEffect(() => {
    rig?.setGaze(gaze);
  }, [rig, gaze]);

  useEffect(() => {
    rig?.setTalking(talking);
  }, [rig, talking]);

  useEffect(() => {
    rig?.setExpression(expression);
  }, [rig, expression]);

  useEffect(() => {
    rig?.setMotion(motion);
  }, [rig, motion]);

  useEffect(() => {
    rig?.setReducedMotion(reducedMotion);
  }, [rig, reducedMotion]);

  return (
    <>
      <div
        ref={boxRef}
        role="img"
        aria-label={label}
        className={cn(
          "transition-opacity duration-500",
          rig ? "opacity-100" : "opacity-0",
          className,
        )}
      />
      {failed && fallback}
    </>
  );
};
