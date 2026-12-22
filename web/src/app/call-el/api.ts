import type { paths } from "@nepp-chan/shared/api";
import { ApiError, client } from "~/lib/api/client";

export type CallWords = NonNullable<
  paths["/elevenlabs/voice/emotion"]["post"]["requestBody"]
>["content"]["application/json"];

/** server が受け取る文の長さ */
export const MAX_WORDS_LENGTH = 1000;

const explainLogin = (e: unknown) =>
  e instanceof ApiError && (e.status === 401 || e.status === 403)
    ? new Error(
        "管理者ログインが必要です。ダッシュボードでログインしてから使ってください。",
      )
    : e;

export const fetchSignedUrl = async () => {
  try {
    const { data, error } = await client.POST("/elevenlabs/voice/signed-url");
    if (error || !data) {
      throw new Error("会話用 URL の取得に失敗しました");
    }
    return data.signedUrl;
  } catch (e) {
    throw explainLogin(e);
  }
};

export const fetchEmotion = async (words: CallWords, signal: AbortSignal) => {
  try {
    const { data, error } = await client.POST("/elevenlabs/voice/emotion", {
      body: words,
      signal,
    });
    if (error || !data) throw new Error("感情を判定できませんでした");
    return data.emotion;
  } catch (e) {
    throw explainLogin(e);
  }
};
