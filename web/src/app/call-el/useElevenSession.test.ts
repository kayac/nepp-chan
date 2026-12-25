import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useElevenSession } from "./useElevenSession";

const { startSession, endSession, fetchSignedUrl, useConversation } =
  vi.hoisted(() => ({
    startSession: vi.fn(),
    endSession: vi.fn(),
    fetchSignedUrl: vi.fn(),
    useConversation: vi.fn(),
  }));

vi.mock("./api", () => ({ fetchSignedUrl }));
vi.mock("@elevenlabs/react", () => ({ useConversation }));

const events = {
  onConnect: vi.fn(),
  onModeChange: vi.fn(),
  onMessage: vi.fn(),
  onInterruption: vi.fn(),
  onAgentResponseCorrection: vi.fn(),
  onDisconnect: vi.fn(),
  onError: vi.fn(),
};
const names = Object.keys(events) as (keyof typeof events)[];
const notifyAll = (payload: string) => {
  const callbacks = useConversation.mock.calls.at(-1)?.[0];
  for (const name of names) callbacks[name](payload);
};
const setup = () => renderHook(() => useElevenSession(events)).result;

beforeEach(() => {
  vi.resetAllMocks();
  fetchSignedUrl.mockResolvedValue("wss://el/x");
  useConversation.mockReturnValue({ startSession, endSession });
});

describe("useElevenSession", () => {
  it("つながった通話の知らせを、そのまま伝える", async () => {
    const session = setup();
    await act(() => session.current.start());
    notifyAll("知らせ");
    for (const name of names) {
      expect(events[name]).toHaveBeenCalledExactlyOnceWith("知らせ");
    }
  });

  it.each([
    [new Error("混み合っています"), "混み合っています"],
    ["429", "会話を開始できませんでした"],
  ])("URL の取得の失敗 %s を onError で伝える", async (reason, message) => {
    fetchSignedUrl.mockRejectedValue(reason);
    const session = setup();
    await act(() => session.current.start());
    expect(events.onError).toHaveBeenCalledExactlyOnceWith(message);
    expect(startSession).not.toHaveBeenCalled();
  });

  type Waiting = PromiseWithResolvers<string>;

  it.each<[string, (waiting: Waiting) => void]>([
    ["成功しても", ({ resolve }) => resolve("wss://el/x")],
    ["失敗しても", ({ reject }) => reject(new Error("429"))],
  ])(
    "URL を待つあいだに切ったら、あとで取得が%s何もしない",
    async (_, settle) => {
      const waiting = Promise.withResolvers<string>();
      fetchSignedUrl.mockReturnValue(waiting.promise);
      const session = setup();
      await act(async () => {
        const starting = session.current.start();
        session.current.stop();
        settle(waiting);
        await starting;
      });
      expect(startSession).not.toHaveBeenCalled();
      expect(events.onError).not.toHaveBeenCalled();
    },
  );

  it("切ってかけ直すとき、次につなぐまでは前の通話の知らせを捨てる", async () => {
    const session = setup();
    await act(() => session.current.start());
    const waiting = Promise.withResolvers<string>();
    fetchSignedUrl.mockReturnValue(waiting.promise);
    session.current.stop();
    const restarting = session.current.start();

    notifyAll("前の通話");
    for (const name of names) expect(events[name]).not.toHaveBeenCalled();

    waiting.resolve("wss://el/y");
    await act(() => restarting);
    notifyAll("次の通話");
    for (const name of names) {
      expect(events[name]).toHaveBeenCalledExactlyOnceWith("次の通話");
    }
  });
});
