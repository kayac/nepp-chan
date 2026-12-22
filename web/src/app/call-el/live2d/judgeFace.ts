import { type CallWords, fetchEmotion } from "../api";

const TIMEOUT_MS = 2500;

export type AskEmotion = typeof fetchEmotion;

/** 読み取れないときはおだやかな顔にする。何も渡さないと笑った口のまま話し、悲しい話でも笑って見える */
export const judgeFace = async (
  words: CallWords,
  ask: AskEmotion = fetchEmotion,
) => {
  const request = new AbortController();
  const timer = setTimeout(() => request.abort(), TIMEOUT_MS);
  try {
    return (await ask(words, request.signal)) ?? "calm";
  } catch (e) {
    if (!request.signal.aborted) console.error(e);
    return "calm";
  } finally {
    clearTimeout(timer);
  }
};
