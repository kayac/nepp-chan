import type { VoiceOutput } from "~/lib/live2d/outputVoice";

export interface CallEvents {
  onConnect: () => void;
  onModeChange: (event: { mode: "speaking" | "listening" }) => void;
  onMessage: (event: { role: "user" | "agent"; message: string }) => void;
  onInterruption: () => void;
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
