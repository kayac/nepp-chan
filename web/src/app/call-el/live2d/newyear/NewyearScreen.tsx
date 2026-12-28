import { cn } from "@nepp-chan/shared/lib/class-merge";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { usePrefersReducedMotion } from "~/hooks/usePrefersReducedMotion";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import { CALL_VIEWS, type CallState, NEWYEAR_CARD_MOTION } from "../callState";
import { CallButton } from "../screen/CallButton";
import { CallHeader } from "../screen/CallHeader";
import { newyearChinOf, type ScreenShape } from "../screen/stageLayout";
import { CardInvitation, CardTitle, Signature } from "./NewyearCard";
import { NewyearEnding } from "./NewyearEnding";
import { NewyearPortrait } from "./NewyearPortrait";
import { PhaseGlide, useHeldWhileLeaving } from "./PhaseGlide";
import { useRibbonReach } from "./useRibbonReach";

interface Props {
  state: CallState;
  shape: ScreenShape;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze: Gaze;
  onCall: () => void;
  onHangUp: () => void;
  onBack: () => void;
  balloons: ReactNode;
}

type Phase = "card" | "call" | "ending";
type Layout = Phase | "callSideways";

const CARD_LABEL =
  "朝焼けの雪の村を背に、白い振袖で手を振るねっぷちゃん。AI副村長ねっぷちゃんより";

const PAGES: Record<Layout, string> = {
  card: "w-[min(100cqw,clamp(320px,46cqh,480px))] pb-3 [--portrait:96.56cqw]",
  call: "w-[min(100cqw,48cqh,480px)] [--portrait:96.56cqw]",
  callSideways:
    "grid h-full w-full grid-cols-[1fr_auto_1fr_auto_1fr_auto_1fr] grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] [--portrait:min(40cqw,78cqh)]",
  ending:
    "w-[min(100cqw,430px)] [--gap:clamp(10px,2.2cqh,24px)] [--portrait:min(57cqw,29cqh)] [@container(max-height:660px)]:[--gap:9px] [@container(max-height:660px)]:[--portrait:25cqh]",
};

const PORTRAIT_PLACES: Record<Layout, string> = {
  card: "mt-[8.1cqw]",
  call: "mt-[9.6cqw]",
  callSideways: "col-start-4 row-span-full",
  ending: "mt-[calc(var(--gap)+.051*var(--portrait))]",
};

const phaseOf = (state: CallState): Phase => {
  if (state === "idle") return "card";
  return state === "ended" ? "ending" : "call";
};

export const NewyearScreen = (props: Props) => {
  const nextPhase = phaseOf(props.state);
  const { held } = useHeldWhileLeaving(nextPhase, props);
  const {
    state,
    shape,
    gesture,
    voice,
    gaze,
    onCall,
    onHangUp,
    onBack,
    balloons,
  } = held;
  const phase = phaseOf(state);
  const sideways = phase === "call" && shape === "landscape";
  const layout = sideways ? "callSideways" : phase;
  const reducedMotion = usePrefersReducedMotion();
  const page = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const reach = useRibbonReach(page, frame);
  const callButton = useRef<HTMLButtonElement>(null);
  const ending = useRef<HTMLElement>(null);
  const previousPhase = useRef(phase);

  useEffect(() => {
    if (previousPhase.current === phase) return;
    previousPhase.current = phase;
    if (phase === "card") callButton.current?.focus({ preventScroll: true });
    if (phase === "ending") ending.current?.focus({ preventScroll: true });
  }, [phase]);

  return (
    <main
      ref={page}
      data-call-theme="newyear"
      className="@container-size h-full overflow-x-hidden overflow-y-auto bg-(--paper-0) font-(family-name:--font-display) text-(--call-ink) [font-feature-settings:normal]"
    >
      <div
        className={cn(
          "grid min-h-full place-items-center pt-[max(2rem,env(safe-area-inset-top))] pb-[max(.5rem,env(safe-area-inset-bottom))]",
          sideways && "h-full",
        )}
      >
        <div
          className={cn("@container flex flex-col items-center", PAGES[layout])}
        >
          {phase === "card" && <CardTitle />}
          {phase === "call" && (
            <CallHeader
              state={state}
              className={cn(
                "animate-newyear-appear-late gap-0 leading-[1.32] tracking-[.04em] [--fs-3xl:clamp(20px,6.8cqw,33px)] [--fs-md:clamp(13px,3.8cqw,17px)] [--fs-xl:clamp(14px,4cqw,18px)] motion-reduce:animate-none [&>h1]:mb-[.8cqw] [&>p:last-child]:[font-family:system-ui] [&>p:last-child]:font-medium [&>p:last-child]:tracking-[.035em]",
                sideways && "col-start-2 row-start-2",
              )}
            />
          )}
          <div
            ref={frame}
            className={cn(
              "pointer-events-none relative w-(--portrait) shrink-0",
              PORTRAIT_PLACES[layout],
            )}
          >
            <PhaseGlide
              phase={nextPhase}
              page={page}
              reducedMotion={reducedMotion}
            >
              <NewyearPortrait
                motion={
                  gesture ??
                  (phase === "card"
                    ? NEWYEAR_CARD_MOTION
                    : CALL_VIEWS[state].motion)
                }
                talking={state === "speaking"}
                voice={voice}
                gaze={gaze}
                label={phase === "card" ? CARD_LABEL : "ねっぷちゃん"}
                reach={reach}
              />
              {phase === "card" && <Signature />}
            </PhaseGlide>
          </div>
          {phase === "card" && (
            <CardInvitation callButton={callButton} onCall={onCall} />
          )}
          {phase === "call" && (
            <>
              <div
                style={
                  { "--chin": newyearChinOf(gesture, shape) } as CSSProperties
                }
                className={cn(
                  "pointer-events-none relative",
                  sideways
                    ? "col-span-3 col-start-1 row-start-3 mt-3 -mr-4 mb-3 ml-3 w-full max-w-70 self-stretch justify-self-center"
                    : "h-(--balloon-row) w-full [--balloon-row:17.8cqw]",
                )}
              >
                <div
                  className={cn(
                    sideways
                      ? "size-full"
                      : "absolute bottom-2 left-1/2 h-[calc((1-var(--chin))*var(--portrait)+var(--balloon-row)-.5rem)] w-[min(100vw-1.25rem,36rem)] -translate-x-1/2",
                  )}
                >
                  {balloons}
                </div>
              </div>
              <div
                className={cn(
                  "flex flex-col items-center gap-[1.7cqw] [--fs-base:clamp(14px,4cqw,17px)] [&_svg]:size-[53%] [&>button]:size-[clamp(56px,18.3cqw,88px)] [&>button]:shadow-none [&>span]:font-medium",
                  sideways ? "col-start-6 row-span-full" : "pb-[15.7cqw]",
                )}
              >
                <CallButton state={state} onCall={onCall} onHangUp={onHangUp} />
              </div>
            </>
          )}
          {phase === "ending" && (
            <NewyearEnding section={ending} onBack={onBack} />
          )}
        </div>
      </div>
    </main>
  );
};
