import type { paths } from "@nepp-chan/shared/api";
import { ensureAnonymousSession } from "~/lib/anonymous-session";
import { client } from "~/lib/api/client";

export type CallWords = NonNullable<
  paths["/elevenlabs/voice/emotion"]["post"]["requestBody"]
>["content"]["application/json"];

export const MAX_WORDS_LENGTH = 1000;

export const fetchSignedUrl = async (theme?: string) => {
  await ensureAnonymousSession();
  const { data, error } = await client.POST("/elevenlabs/voice/signed-url", {
    body: { theme },
  });
  if (error || !data) throw new Error("会話用 URL の取得に失敗しました");
  return data.signedUrl;
};

export const fetchEmotion = async (words: CallWords, signal: AbortSignal) => {
  const { data, error } = await client.POST("/elevenlabs/voice/emotion", {
    body: words,
    signal,
  });
  if (error || !data) throw new Error("感情を判定できませんでした");
  return data.emotion;
};
