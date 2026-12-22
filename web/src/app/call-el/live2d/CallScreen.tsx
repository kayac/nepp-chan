import { PhoneIcon } from "@heroicons/react/24/solid";
import { cn } from "@nepp-chan/shared/lib/class-merge";
import type { CSSProperties, ReactNode } from "react";
import type { Character } from "~/lib/live2d/character";
import type { Motion } from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import {
  CALL_VIEWS,
  type CallState,
  canHangUp,
  isBeforeConnection,
} from "./callState";
import { Portrait } from "./Portrait";
import { chinOf, LOWEST_CHIN } from "./stageLayout";
import { formatCallDuration, useCallDuration } from "./useCallDuration";

interface Props {
  character: Character;
  state: CallState;
  gesture: Motion | null;
  voice: VoiceSource | null;
  gaze?: Gaze;
  onCall: () => void;
  onHangUp: () => void;
  balloons?: ReactNode;
  sideButton?: ReactNode;
}

const ROUND_BUTTON =
  "grid size-18 place-items-center rounded-full shadow-(--shadow-float-md) transition-transform active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-(--paper-0)";

// 縦長の画面は顎の下から受話器の上まで、横向きは名前の下、広い画面は丸の両わき
const BALLOON_BAND = [
  "pointer-events-none absolute inset-x-3 bottom-2 mx-auto [--band-chin:var(--chin)] h-[calc(50%-(var(--band-chin)-0.35)*var(--portrait)-0.5rem)] max-w-xl",
  // 幅 360px の画面で、左右 2 列の 1 行に 8 文字入る
  "[@media(min-height:501px)_and_(max-height:840px)]:inset-x-2.5",
  // 背の低い画面では、あとから顔が沈んでもバルーンの 1 行目が隠れないよう、はじめから沈んだ顔に合わせる。640px より低いと 1 行しか入らなくなるので合わせない
  "[@media(min-height:640px)_and_(max-height:840px)]:[--band-chin:var(--lowest-chin)]",
  "[@media(max-height:500px)]:right-auto [@media(max-height:500px)]:bottom-[max(0.75rem,env(safe-area-inset-bottom))] [@media(max-height:500px)]:left-[calc((100cqw-var(--portrait)-18rem)/8+0.75rem)] [@media(max-height:500px)]:h-[calc((100cqh-6.75rem)/2)] [@media(max-height:500px)]:w-70",
  "[@media(min-width:1152px)_and_(min-height:501px)]:h-[60cqh] [@media(min-width:1152px)_and_(min-height:501px)]:max-w-[calc(var(--portrait)+41rem)]",
];

export const CallScreen = ({
  character,
  state,
  gesture,
  voice,
  gaze,
  onCall,
  onHangUp,
  balloons,
  sideButton,
}: Props) => {
  const seconds = useCallDuration(state);
  const { statusText, buttonLabel } = CALL_VIEWS[state];
  const hangUp = canHangUp(state);

  return (
    <main className="@container-size relative isolate flex h-full flex-col items-center justify-between overflow-hidden [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:justify-evenly pt-[max(2.5rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))] text-(--paper-0) [--portrait:min(80cqw,(100cqh-17rem)/1.3,28rem)] [@media(max-height:500px)]:[--portrait:min(40cqw,100cqh/1.35)]">
      <div
        aria-hidden="true"
        className="absolute inset-0 isolate -z-10 bg-linear-to-b from-(--teal-900) via-(--teal-800) to-(--teal-700)"
      >
        <div className="size-full bg-[url(/bg-winter.png)] bg-cover bg-bottom opacity-70 brightness-[.56] contrast-500 mix-blend-soft-light" />
      </div>
      <header className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-(family-name:--font-display) text-(length:--fs-3xl) leading-(--lh-tight) font-bold">
          ねっぷちゃん
        </h1>
        <p role="status" className="text-(length:--fs-md) text-(--teal-100)">
          {statusText}
        </p>
        <p
          className={cn(
            "text-(length:--fs-xl) tabular-nums",
            isBeforeConnection(state) && "invisible",
          )}
        >
          <span className="sr-only">通話時間 </span>
          {formatCallDuration(seconds)}
        </p>
      </header>
      <div className="relative flex w-full flex-1 items-center justify-center [@media(max-height:500px)]:contents">
        <Portrait
          character={character}
          state={state}
          gesture={gesture}
          voice={voice}
          gaze={gaze}
          className="w-(--portrait) translate-y-[15%]"
        />
        {balloons && (
          <div
            className={cn(BALLOON_BAND)}
            style={
              {
                "--chin": chinOf(gesture),
                "--lowest-chin": LOWEST_CHIN,
              } as CSSProperties
            }
          >
            {balloons}
          </div>
        )}
      </div>
      <div
        className={cn(
          "flex flex-col items-center gap-2",
          sideButton && "relative",
        )}
      >
        <button
          type="button"
          aria-label={buttonLabel}
          onClick={hangUp ? onHangUp : onCall}
          className={cn(
            ROUND_BUTTON,
            hangUp
              ? "bg-(--danger) text-(--paper-0)"
              : "bg-(--paper-0) text-(--teal-700)",
          )}
        >
          <PhoneIcon
            className={cn(
              "size-8 transition-transform duration-300",
              hangUp && "rotate-[135deg]",
            )}
          />
        </button>
        <span aria-hidden="true" className="text-(length:--fs-base) font-bold">
          {buttonLabel}
        </span>
        {sideButton && (
          <div className="absolute top-3 left-full ml-3 [@media(max-height:500px)]:top-full [@media(max-height:500px)]:left-auto [@media(max-height:500px)]:mt-3 [@media(max-height:500px)]:ml-0">
            {sideButton}
          </div>
        )}
      </div>
    </main>
  );
};
