import { PhoneIcon } from "@heroicons/react/24/solid";
import type { RefObject } from "react";
import { CALL_VIEWS } from "../callState";
import { MACHI_NO_AI_CONTACT_URL } from "./links";
import { MachiNoAiMark } from "./MachiNoAiMark";

export const EndingRibbon = () => (
  <svg
    aria-hidden="true"
    viewBox="0 0 400 80"
    fill="none"
    stroke="#df482d"
    strokeWidth="1.65"
    strokeLinecap="round"
    className="absolute bottom-[2.67%] left-1/2 w-[100cqw] -translate-x-1/2"
  >
    <path d="M8 42C37 23 78 64 77 32C76 16 48 33 72 47Q94 61 139 42" />
    <path d="M261 42Q306 61 328 47C352 33 324 16 323 32C322 64 363 23 392 42" />
  </svg>
);

interface Props {
  section: RefObject<HTMLElement | null>;
  onBack: () => void;
}

const FOCUS =
  "focus-visible:outline-3 focus-visible:outline-offset-5 focus-visible:outline-(--call-ink)";

export const NewyearEnding = ({ section, onBack }: Props) => (
  <section
    ref={section}
    tabIndex={-1}
    aria-label="まちのAI"
    className="flex w-full animate-newyear-appear flex-col items-center text-center outline-none motion-reduce:animate-none"
  >
    <p role="status" className="sr-only">
      {CALL_VIEWS.ended.statusText}
    </p>
    <h1 className="mt-[calc(var(--gap)+.016*var(--portrait))] flex items-center gap-[.32em] text-[length:clamp(28px,8.2cqw,36px)] leading-[1.3] font-bold tracking-[.045em] text-[#1f6f55]">
      <MachiNoAiMark className="h-auto w-[1.55em]" />
      まちのAI
    </h1>
    <h2 className="mt-(--gap) font-['Hiragino_Mincho_ProN','Yu_Mincho',serif] text-[length:clamp(17px,5.1cqw,22px)] leading-[1.55] font-semibold tracking-[.028em]">
      あなたのまちにも、話せるAIを。
    </h2>
    <p className="mt-2.25 text-[length:clamp(13px,3.7cqw,16px)] leading-[1.8] tracking-[.025em] text-[#405d5d]">
      観光案内や、暮らしの相談に。
      <br />
      どんな場面で使えるか、一緒に考えます。
    </p>
    <a
      href={MACHI_NO_AI_CONTACT_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={`mt-[calc(var(--gap)*1.3)] flex min-h-[clamp(52px,15cqw,62px)] w-[84%] items-center justify-center gap-3 rounded-full bg-[#006b66] text-[length:clamp(17px,4.7cqw,20px)] font-bold tracking-[.04em] text-white shadow-[0_4px_10px_#005a611f] active:bg-[#004a48] ${FOCUS}`}
    >
      まちのAIに相談する
      <svg
        aria-hidden="true"
        viewBox="0 0 18 18"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
        className="size-4.5"
      >
        <path d="M3 15 15 3M4 3H15V14" />
      </svg>
    </a>
    <button
      type="button"
      onClick={onBack}
      className={`mt-(--gap) flex min-h-11.5 items-center gap-1.5 px-[4cqw] text-[length:clamp(13px,3.6cqw,15px)] text-[#416663] ${FOCUS}`}
    >
      <PhoneIcon className="size-3.75" />
      もう一度話す
    </button>
  </section>
);
