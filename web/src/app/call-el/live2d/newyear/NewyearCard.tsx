import { PhoneIcon } from "@heroicons/react/24/solid";
import type { RefObject } from "react";
import { ART_STYLE, ART_VIEW_BOX } from "./artFrame";
import { MACHI_NO_AI_URL, PRIVACY_POLICY_URL } from "./links";
import { MachiNoAiMark } from "./MachiNoAiMark";

export const CardTitle = () => (
  <h1 className="w-[94.85cqw]">
    <img
      src="/newyear/title.webp"
      width={1395}
      height={283}
      alt="2027 あけましておめでとうございます"
      className="h-auto w-full"
    />
  </h1>
);

const SheepYearSeal = () => (
  <svg x="849" y="1084" width="62" height="62" viewBox="0 0 32 32">
    <g
      transform="rotate(-8 16 16)"
      fill="none"
      stroke="#d33322"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        strokeWidth="1.45"
        d="M2.2 2.5Q13 1.7 29.6 2.2L29.9 20 29.5 29.4Q22 29.9 2.1 29.7L2.4 12Z"
      />
      <path
        strokeWidth="1.95"
        d="M8.6 9.1Q16 9.4 23.5 8.8M6.2 14.6L25.8 14M15.8 5.6Q16.3 15 15.8 26M15.6 14.7Q12 21 6.4 24M16.6 14.6Q20.4 21.2 25.7 23.6"
      />
    </g>
  </svg>
);

export const Signature = () => (
  <svg
    aria-hidden="true"
    viewBox={ART_VIEW_BOX}
    style={ART_STYLE}
    className="absolute overflow-visible"
  >
    <g transform="translate(-68 5)">
      <image
        href="/newyear/signature.webp"
        x="569"
        y="1072"
        width="358"
        height="138"
      />
      <text
        x="564"
        y="1177"
        textAnchor="end"
        transform="rotate(-8 564 1177)"
        fill="#562f17"
        fontFamily="Klee, Hiragino Maru Gothic ProN, Zen Maru Gothic, Hiragino Sans, sans-serif"
        fontSize="36"
        fontWeight="600"
        letterSpacing="1.5"
        textLength="155"
        lengthAdjust="spacingAndGlyphs"
      >
        AI副村長
      </text>
    </g>
    <SheepYearSeal />
  </svg>
);

interface Props {
  callButton: RefObject<HTMLButtonElement | null>;
  onCall: () => void;
}

const BLOSSOM = "absolute top-1/2 h-auto w-[19%] -translate-y-1/2";
const LINK =
  "inline-flex min-h-11 items-center focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--call-ink)";
const SMALL_PRINT = "text-[length:clamp(11px,2.85cqw,13px)] text-[#586d6e]";

export const CardInvitation = ({ callButton, onCall }: Props) => (
  <div className="flex w-full animate-newyear-appear flex-col items-center text-center motion-reduce:animate-none">
    <p className="mt-[calc(10.14cqw+8px)] text-[length:clamp(14px,4.4cqw,20px)] leading-6 font-semibold tracking-[.018em]">
      声でお話しできるようになりました！
    </p>
    <div className="relative mt-2 grid h-[clamp(64px,18.6cqw,88px)] w-full place-items-center [@container(max-height:720px)]:mt-1">
      <img
        src="/newyear/blossom-left.webp"
        alt=""
        className={`${BLOSSOM} left-0`}
      />
      <button
        ref={callButton}
        type="button"
        onClick={onCall}
        className="flex h-[clamp(48px,14.4cqw,64px)] w-[57%] items-center justify-center gap-[2.4cqw] rounded-full bg-linear-[165deg,#007c78,#006365] text-[length:clamp(16px,4.85cqw,22px)] leading-none font-bold tracking-[.045em] whitespace-nowrap text-white shadow-[0_1cqw_2.8cqw_#005a6126] active:scale-95 focus-visible:outline-3 focus-visible:outline-offset-5 focus-visible:outline-(--call-ink) motion-safe:transition-transform"
      >
        <PhoneIcon className="size-[5.4cqw]" />
        今ここで話す
      </button>
      <img
        src="/newyear/blossom-right.webp"
        alt=""
        className={`${BLOSSOM} right-0`}
      />
    </div>
    <p className="mt-4 pt-2 text-[length:clamp(12px,3.12cqw,14px)] leading-5 tracking-[.015em] text-[#496365] [@container(max-height:720px)]:mt-2">
      本年もまちのAIをよろしくお願いいたします。
    </p>
    <footer className="flex flex-col items-center">
      <div className="mt-2.25 flex items-center gap-[1.2em] text-[length:clamp(11px,2.85cqw,13px)] [@container(max-height:720px)]:mt-px">
        <a
          href={MACHI_NO_AI_URL}
          target="_blank"
          rel="noopener noreferrer"
          className={`${LINK} gap-[.5em] font-['Zen_Maru_Gothic','Hiragino_Maru_Gothic_ProN','Hiragino_Sans',sans-serif] text-[length:clamp(14px,3.85cqw,17px)] font-bold tracking-[.05em] whitespace-nowrap text-[#256e57] hover:opacity-80`}
        >
          <MachiNoAiMark className="h-[1.58em] w-auto" />
          まちのAI
        </a>
        <span className="h-4 border-l border-[#c6d3d2]" />
        <span className="flex w-[clamp(96px,26cqw,115px)] items-center justify-between">
          <img src="/newyear/kayac-mark.svg" alt="" className="w-[34.55%]" />
          <img
            src="/newyear/kayac-logo.svg"
            alt="面白法人カヤック"
            className="w-[62.96%]"
          />
        </span>
      </div>
      <a
        href={PRIVACY_POLICY_URL}
        target="_blank"
        rel="noopener noreferrer"
        className={`${LINK} ${SMALL_PRINT} underline underline-offset-[.26em]`}
      >
        プライバシーポリシー
      </a>
    </footer>
  </div>
);
