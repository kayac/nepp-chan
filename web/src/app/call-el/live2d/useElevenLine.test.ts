import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallEvents } from "./callLine";
import { useElevenLine } from "./useElevenLine";

const { useElevenConversation } = vi.hoisted(() => ({
  useElevenConversation: vi.fn(),
}));

vi.mock("../useElevenConversation", () => ({ useElevenConversation }));

const events = { onDisconnect: vi.fn() } as unknown as CallEvents;
const conversation = {
  start: vi.fn(),
  stop: vi.fn(),
  getOutputByteFrequencyData: () => new Uint8Array(1024).fill(255),
};
const setup = () => renderHook(() => useElevenLine(events)).result.current;

beforeEach(() => {
  vi.resetAllMocks();
  useElevenConversation.mockReturnValue(conversation);
});

describe("useElevenLine", () => {
  it("かけるまでは、つながない", () => {
    const line = setup();
    expect(conversation.start).not.toHaveBeenCalled();
    line.dial();
    expect(conversation.start).toHaveBeenCalledTimes(1);
  });

  it("自分で切った知らせは伝えず、相手が切った知らせは伝える", () => {
    setup();
    const { onDisconnect } = useElevenConversation.mock.calls[0][0];
    onDisconnect({ reason: "user" });
    expect(events.onDisconnect).not.toHaveBeenCalled();
    onDisconnect({ reason: "agent" });
    expect(events.onDisconnect).toHaveBeenCalledTimes(1);
  });

  it("SDK の声の成分をそのまま渡す", () => {
    expect(setup().output.getOutputByteFrequencyData()[0]).toBe(255);
  });
});
