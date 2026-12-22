import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useElevenConversation } from "./useElevenConversation";

const { startSession, endSession, fetchSignedUrl, useConversation } =
  vi.hoisted(() => ({
    startSession: vi.fn(),
    endSession: vi.fn(),
    fetchSignedUrl: vi.fn(),
    useConversation: vi.fn(),
  }));

vi.mock("./api", () => ({ fetchSignedUrl }));
vi.mock("@elevenlabs/react", () => ({ useConversation }));

type Callbacks = Parameters<typeof useConversation>[0];
const callbacks = () => useConversation.mock.calls.at(-1)?.[0] as Callbacks;

beforeEach(() => {
  vi.clearAllMocks();
  fetchSignedUrl.mockResolvedValue("wss://el/x");
  useConversation.mockReturnValue({
    startSession,
    endSession,
    status: "disconnected",
    mode: "listening",
  });
});

describe("useElevenConversation", () => {
  it("signed URL を取ってから websocket で startSession する", async () => {
    const { result } = renderHook(() => useElevenConversation());
    await act(() => result.current.start());
    expect(startSession).toHaveBeenCalledWith({
      signedUrl: "wss://el/x",
      connectionType: "websocket",
    });
  });

  it("signed URL の取得に失敗したら error を出して startSession しない", async () => {
    fetchSignedUrl.mockRejectedValue(new Error("管理者ログインが必要です"));
    const { result } = renderHook(() => useElevenConversation());
    await act(() => result.current.start());
    expect(result.current.error).toBe("管理者ログインが必要です");
    expect(startSession).not.toHaveBeenCalled();
  });

  it("onMessage の発話を role 付きで積み、start で消す", async () => {
    const { result } = renderHook(() => useElevenConversation());
    act(() => {
      callbacks().onMessage({ role: "user", message: "こんにちは" });
      callbacks().onMessage({ role: "agent", message: "やあ" });
    });
    expect(result.current.lines).toEqual([
      { id: 0, role: "user", text: "こんにちは" },
      { id: 1, role: "agent", text: "やあ" },
    ]);
    await act(() => result.current.start());
    expect(result.current.lines).toEqual([]);
  });

  it("onError のメッセージを error として持ち、start で消す", async () => {
    const { result } = renderHook(() => useElevenConversation());
    act(() => callbacks().onError("boom"));
    expect(result.current.error).toBe("boom");
    await act(() => result.current.start());
    expect(result.current.error).toBeNull();
  });

  it("stop は endSession をそのまま呼ぶ", () => {
    const { result } = renderHook(() => useElevenConversation());
    result.current.stop();
    expect(endSession).toHaveBeenCalled();
  });

  it.each(["つながる", "失敗する"])(
    "URL を待つあいだに切ったら、あとで URL の取得が%s場合も何もしない",
    async (outcome) => {
      const waiting = Promise.withResolvers<string>();
      fetchSignedUrl.mockReturnValue(waiting.promise);
      const onError = vi.fn();
      const { result } = renderHook(() => useElevenConversation({ onError }));
      await act(async () => {
        const starting = result.current.start();
        result.current.stop();
        if (outcome === "つながる") waiting.resolve("wss://el/x");
        else waiting.reject(new Error("429"));
        await starting;
      });
      expect(startSession).not.toHaveBeenCalled();
      expect(result.current.error).toBeNull();
      expect(onError).not.toHaveBeenCalled();
    },
  );

  it("切ってかけ直すとき、次につなぐまでは前の通話の知らせを捨てる", async () => {
    const events = {
      onConnect: vi.fn(),
      onModeChange: vi.fn(),
      onMessage: vi.fn(),
      onInterruption: vi.fn(),
      onAgentResponseCorrection: vi.fn(),
      onDisconnect: vi.fn(),
      onError: vi.fn(),
    };
    const { result } = renderHook(() => useElevenConversation(events));
    await act(() => result.current.start());
    const waiting = Promise.withResolvers<string>();
    fetchSignedUrl.mockReturnValue(waiting.promise);
    let restarting: Promise<void> | undefined;
    act(() => {
      result.current.stop();
      restarting = result.current.start();
    });

    act(() => {
      for (const name of Object.keys(events)) {
        callbacks()[name]({ role: "agent", message: "前の通話" });
      }
    });
    expect(result.current.lines).toEqual([]);
    expect(result.current.error).toBeNull();
    for (const handler of Object.values(events)) {
      expect(handler).not.toHaveBeenCalled();
    }

    await act(async () => {
      waiting.resolve("wss://el/y");
      await restarting;
    });
    act(() => callbacks().onMessage({ role: "agent", message: "やあ" }));
    expect(result.current.lines.map(({ text }) => text)).toEqual(["やあ"]);
    expect(events.onMessage).toHaveBeenCalledTimes(1);
  });

  it("渡された受け手にも、SDK の知らせと URL の取得の失敗を伝える", async () => {
    const events = {
      onConnect: vi.fn(),
      onMessage: vi.fn(),
      onError: vi.fn(),
    };
    const { result } = renderHook(() => useElevenConversation(events));
    const message = { role: "agent", message: "やあ" };
    act(() => {
      callbacks().onConnect();
      callbacks().onMessage(message);
      callbacks().onError("boom");
    });
    expect(events.onConnect).toHaveBeenCalledTimes(1);
    expect(events.onMessage).toHaveBeenCalledWith(message);
    expect(events.onError.mock.lastCall?.[0]).toBe("boom");
    fetchSignedUrl.mockRejectedValue(new Error("混み合っています"));
    await act(() => result.current.start());
    expect(events.onError.mock.lastCall?.[0]).toBe("混み合っています");
  });
});
