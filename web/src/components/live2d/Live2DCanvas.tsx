import { cn } from "@nepp-chan/shared/lib/class-merge";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";
import type { Camera, Size } from "~/lib/live2d/camera";
import { type Character, loadPartImages } from "~/lib/live2d/character";
import { createRig, type Motion, type Rig } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";

interface Props {
  character: Character;
  /** 同じ動きをもう一度させるときは、新しいオブジェクトを渡す */
  motion: Motion | null;
  talking: boolean;
  voice: VoiceSource | null;
  /** 渡すと自分で視線を動かす。無ければポインターを追う */
  gaze?: Gaze;
  label: string;
  cameraFor: (size: Size) => Camera;
  fallback: ReactNode;
  className?: string;
}

export const Live2DCanvas = ({
  character,
  motion,
  talking,
  voice,
  gaze,
  label,
  cameraFor,
  fallback,
  className,
}: Props) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rig, setRig] = useState<Rig | null>(null);
  const [failed, setFailed] = useState(false);
  const reducedMotion = usePrefersReducedMotion();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let created: Rig | null = null;
    setFailed(false);
    loadPartImages(character)
      .then((images) => {
        if (disposed) return;
        created = createRig({ canvas, images, cameraFor });
        setRig(created);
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
    rig?.setMotion(motion);
  }, [rig, motion]);

  useEffect(() => {
    rig?.setReducedMotion(reducedMotion);
  }, [rig, reducedMotion]);

  return (
    <>
      <canvas
        ref={canvasRef}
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
