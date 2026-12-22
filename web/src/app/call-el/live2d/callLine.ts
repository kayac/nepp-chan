import type { VoiceOutput } from "~/lib/live2d/outputVoice";

/** ElevenLabs の SDK のコールバックと同じ形。作り物の会話も、同じ順番とくせで呼ぶ */
export interface CallEvents {
  onConnect: () => void;
  /** speaking は音が届いたとき、listening は音が途切れたとき。話の途中でも listening になる */
  onModeChange: (event: { mode: "speaking" | "listening" }) => void;
  /** agent の全文は、ふつう音が流れ始めたあとに届く */
  onMessage: (event: { role: "user" | "agent"; message: string }) => void;
  onInterruption: () => void;
  /** 割り込まれた返事を、言えた所までに直した文。届かないこともある */
  onAgentResponseCorrection: (event: {
    original_agent_response: string;
    corrected_agent_response: string;
  }) => void;
  onDisconnect: (event: {
    reason: "agent" | "error";
    message?: string;
  }) => void;
  onError: (message: string) => void;
}

export interface CallLine {
  output: VoiceOutput;
  dial: () => void;
  hangUp: () => void;
}
