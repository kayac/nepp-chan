import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReplayScript } from "./replayScripts";
import { openReplayVoice } from "./replayVoice";
import { useReplayLine } from "./useReplayLine";

vi.mock("./replayVoice", () => ({ openReplayVoice: vi.fn() }));

const voice = {
  speak: vi.fn(),
  hush: vi.fn(),
  close: vi.fn(),
  getOutputByteFrequencyData: () => new Uint8Array(1024).fill(255),
};
const heard: string[] = [];
const events = {
  onConnect: () => heard.push("connect"),
  onModeChange: ({ mode }: { mode: string }) => heard.push(mode),
  onMessage: ({ role, message }: { role: string; message: string }) =>
    heard.push(`${role}:${message}`),
  onInterruption: () => heard.push("interruption"),
  onAgentResponseCorrection: ({
    corrected_agent_response,
  }: {
    corrected_agent_response: string;
  }) => heard.push(`corrected:${corrected_agent_response}`),
  onDisconnect: ({ reason }: { reason: string }) =>
    heard.push(`disconnect:${reason}`),
  onError: vi.fn(),
};
const script: ReplayScript = {
  agentHangsUp: true,
  replies: [
    {
      caller: "えきは？",
      parts: ["えきはね、まっすぐ いって、"],
      judged: "guide",
      interruptedAfter: 1000,
      corrected: "えきはね、",
    },
    { parts: ["またね、ばいばい"], judged: "greeting" },
  ],
};
const setup = () => renderHook(() => useReplayLine(events, script));
const spectrumOf = ({ result }: ReturnType<typeof setup>) =>
  result.current.output.getOutputByteFrequencyData();

beforeEach(() => {
  vi.clearAllMocks();
  heard.length = 0;
  vi.mocked(openReplayVoice).mockReturnValue(voice);
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("useReplayLine", () => {
  it("台本どおりに、本物と同じ出来事を起こす", () => {
    const { result } = setup();
    act(() => result.current.dial());
    act(() => vi.runAllTimers());
    expect(heard).toEqual([
      "connect",
      "user:えきは？",
      "speaking",
      "agent:えきはね、まっすぐ いって、",
      "interruption",
      "listening",
      "corrected:えきはね、",
      "speaking",
      "agent:またね、ばいばい",
      "listening",
      "disconnect:agent",
    ]);
    expect(voice.speak).toHaveBeenCalledTimes(2);
  });

  it("話しているあいだだけ、声の成分を返す", () => {
    const line = setup();
    const { result } = line;
    expect(spectrumOf(line)).toHaveLength(0);
    act(() => result.current.dial());
    act(() => vi.advanceTimersByTime(4100));
    expect(spectrumOf(line)[0]).toBe(255);
  });

  it("切ると、声も残りの台本も止まる", () => {
    const { result } = setup();
    act(() => result.current.dial());
    act(() => vi.advanceTimersByTime(4100));
    act(() => result.current.hangUp());
    const before = heard.length;
    act(() => vi.runAllTimers());
    expect(heard).toHaveLength(before);
    expect(voice.close).toHaveBeenCalledTimes(1);
  });
});
