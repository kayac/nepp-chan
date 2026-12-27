import type { Motion } from "~/lib/live2d/createRig";

export const CALL_STATES = [
  "idle",
  "connecting",
  "listening",
  "speaking",
  "ended",
] as const;

export type CallState = (typeof CALL_STATES)[number];

interface CallView {
  statusText: string;
  buttonLabel: string;
  motion: Motion;
}

export const CALL_VIEWS: Record<CallState, CallView> = {
  idle: {
    statusText: "ボタンを押すと通話が始まります",
    buttonLabel: "電話をかける",
    motion: { id: "breeze" },
  },
  connecting: {
    statusText: "呼び出しています…",
    buttonLabel: "切る",
    motion: { id: "look_around" },
  },
  listening: {
    statusText: "聞いています",
    buttonLabel: "切る",
    motion: { id: "listen_lean" },
  },
  speaking: {
    statusText: "話しています",
    buttonLabel: "切る",
    motion: { id: "talk" },
  },
  ended: {
    statusText: "通話が終了しました",
    buttonLabel: "かけ直す",
    motion: { id: "wave_bye" },
  },
};

export const NEWYEAR_CARD_MOTION: Motion = { id: "newyear_wave" };

export const isBeforeConnection = (state: CallState) =>
  state === "idle" || state === "connecting";

export const isConnected = (state: CallState) =>
  state === "listening" || state === "speaking";

export const canHangUp = (state: CallState) =>
  state === "connecting" || isConnected(state);
