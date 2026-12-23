import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CallEvents } from "./callLine";
import { useElevenLine } from "./useElevenLine";

const { useElevenSession } = vi.hoisted(() => ({
  useElevenSession: vi.fn(),
}));

vi.mock("../useElevenSession", () => ({ useElevenSession }));

const events = { onDisconnect: vi.fn() } as unknown as CallEvents;
const conversation = {
  start: vi.fn(),
  stop: vi.fn(),
  getOutputByteFrequencyData: () => new Uint8Array(1024).fill(255),
};
const setup = () => renderHook(() => useElevenLine(events)).result.current;

beforeEach(() => {
  vi.resetAllMocks();
  useElevenSession.mockReturnValue(conversation);
});

describe("useElevenLine", () => {
  it("自分で切った知らせは伝えず、相手が切った知らせは伝える", () => {
    setup();
    const { onDisconnect } = useElevenSession.mock.calls[0][0];
    onDisconnect({ reason: "user" });
    expect(events.onDisconnect).not.toHaveBeenCalled();
    onDisconnect({ reason: "agent" });
    expect(events.onDisconnect).toHaveBeenCalledTimes(1);
  });
});
