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
  onMessage: vi.fn(),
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

    const caller = (message: string) => ({ role: "user", message });
    const neppchan = (message: string) => ({ role: "agent", message });
    const told = () =>
      conversation.sendContextualUpdate.mock.calls.map(([text]) =>
        text.includes("済んだ") ? "済んだ" : "お願い",
      );

    it("相手のひと言への最初の返事のあとに 1 回だけ、あいさつは済んだと渡す", () => {
      const { onConnect, onMessage } = setup();
      onConnect();
      onMessage(neppchan("もしもし、ねっぷちゃんだよ"));
      onMessage(caller("こんにちは"));
      expect(told()).toEqual(["お願い"]);
      onMessage(neppchan("あけましておめでとう"));
      expect(told()).toEqual(["お願い", "済んだ"]);
      onMessage(caller("役場はいつまで休み？"));
      onMessage(neppchan("調べてみるね"));
      expect(told()).toEqual(["お願い", "済んだ"]);
    });

    it.each([
      ["相手の空の文", [caller(" "), neppchan("もしもし")]],
      ["ねっぷちゃんの空の文", [caller("こんにちは"), neppchan("")]],
    ])("%sは、ひと言や返事に数えない", (_, messages) => {
      const { onConnect, onMessage } = setup();
      onConnect();
      for (const message of messages) onMessage(message);
      expect(told()).toEqual(["お願い"]);
    });

    it("かけ直した通話でも、つながったときと最初の返事のあとに渡し直す", () => {
      const { onConnect, onMessage } = setup();
      onConnect();
      onMessage(caller("こんにちは"));
      onMessage(neppchan("あけましておめでとう"));
      onConnect();
      onMessage(neppchan("もしもし、ねっぷちゃんだよ"));
      expect(told()).toEqual(["お願い", "済んだ", "お願い"]);
      onMessage(caller("また来たよ"));
      onMessage(neppchan("あけましておめでとう"));
      expect(told()).toEqual(["お願い", "済んだ", "お願い", "済んだ"]);
    });

    it("文を渡せなくても、つながった知らせと会話を伝え、通話を切らない", () => {
      const reason = new Error("No active conversation");
      const logged = vi.spyOn(console, "error").mockReturnValue();
      conversation.sendContextualUpdate.mockImplementation(() => {
        throw reason;
      });
      const talk = [caller("こんにちは"), neppchan("やあ")];
      const { onConnect, onMessage } = setup();
      onConnect();
      for (const message of talk) onMessage(message);
      expect(logged.mock.calls).toEqual([[reason], [reason]]);
      logged.mockRestore();
      expect(events.onConnect).toHaveBeenCalledTimes(1);
      expect(vi.mocked(events.onMessage).mock.calls).toEqual(
        talk.map((message) => [message]),
      );
      expect(conversation.stop).not.toHaveBeenCalled();
    });
  });
});
