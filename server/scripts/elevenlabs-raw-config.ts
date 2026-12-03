const REALTIME_MODEL = "eleven_realtime_v1_max";

// SDK のリクエスト型に無いキーは送信前に落とされるため、生 API で設定する
export const patchUntypedConversationConfig = (
  apiKey: string,
  agentId: string,
) =>
  fetch(`https://api.elevenlabs.io/v1/convai/agents/${agentId}`, {
    method: "PATCH",
    headers: { "xi-api-key": apiKey, "content-type": "application/json" },
    body: JSON.stringify({
      conversation_config: {
        realtime_model: REALTIME_MODEL,
        vad: { background_voice_detection: true },
      },
    }),
  });
