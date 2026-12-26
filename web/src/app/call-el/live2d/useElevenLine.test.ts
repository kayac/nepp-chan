import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CallEvents } from "./callLine";
import { useElevenLine } from "./useElevenLine";

const { useElevenSession } = vi.hoisted(() => ({
  useElevenSession: vi.fn(),
}));

vi.mock("../useElevenSession", () => ({ useElevenSession }));

const events = {
  onConnect: vi.fn(),
  onDisconnect: vi.fn(),
} as unknown as CallEvents;
const conversation = {
  start: vi.fn(),
  stop: vi.fn(),
  sendContextualUpdate: vi.fn(),
  getOutputByteFrequencyData: () => new Uint8Array(1024).fill(255),
};
const setup = () => {
  renderHook(() => useElevenLine(events));
  return useElevenSession.mock.calls[0][0];
};

beforeEach(() => {
  vi.resetAllMocks();
  useElevenSession.mockReturnValue(conversation);
});

describe("useElevenLine", () => {
  it("自分で切った知らせは伝えず、相手が切った知らせは伝える", () => {
    const { onDisconnect } = setup();
    onDisconnect({ reason: "user" });
    expect(events.onDisconnect).not.toHaveBeenCalled();
    onDisconnect({ reason: "agent" });
    expect(events.onDisconnect).toHaveBeenCalledTimes(1);
  });

  describe("お正月の間の年賀版", () => {
    beforeEach(() => {
      vi.setSystemTime("2027-01-03T12:00:00+09:00");
      window.history.replaceState(null, "", "/talk?theme=newyear");
    });

    afterEach(() => {
      vi.useRealTimers();
      window.history.replaceState(null, "", "/");
    });

    it("かけ直した通話にも、つながるたびに 1 回ずつ文を渡す", () => {
      const { onConnect } = setup();
      onConnect();
      expect(conversation.sendContextualUpdate).toHaveBeenCalledTimes(1);
      onConnect();
      expect(conversation.sendContextualUpdate).toHaveBeenCalledTimes(2);
    });

    it("文を渡せなくても、つながった知らせを伝え、通話を切らない", () => {
      const reason = new Error("No active conversation");
      const logged = vi.spyOn(console, "error").mockReturnValue();
      conversation.sendContextualUpdate.mockImplementation(() => {
        throw reason;
      });
      setup().onConnect();
      expect(logged).toHaveBeenCalledExactlyOnceWith(reason);
      logged.mockRestore();
      expect(events.onConnect).toHaveBeenCalledTimes(1);
      expect(conversation.stop).not.toHaveBeenCalled();
    });
  });
});
