import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { fetchEmotion, fetchSignedUrl } from "../api";
import type { CallEvents } from "./callLine";
import { LiveCall } from "./LiveCall";

const { startSession, endSession, sendContextualUpdate, useConversation } =
  vi.hoisted(() => ({
    startSession: vi.fn(),
    endSession: vi.fn(),
    sendContextualUpdate: vi.fn(),
    useConversation: vi.fn(),
  }));

vi.mock("@elevenlabs/react", () => ({
  ConversationProvider: ({ children }: { children: React.ReactNode }) =>
    children,
  useConversation,
}));
vi.mock("~/components/live2d/Live2DCanvas", () => ({
  Live2DCanvas: vi.fn(),
}));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchEmotion: vi.fn(),
  fetchSignedUrl: vi.fn(),
}));

const events = () => useConversation.mock.calls.at(-1)?.[0] as CallEvents;
const shown = () => vi.mocked(Live2DCanvas).mock.lastCall?.[0];
const call = () =>
  userEvent.click(
    screen.getByRole("button", { name: /電話をかける|今ここで話す/ }),
  );

beforeEach(() => {
  vi.resetAllMocks();
  stubReducedMotion(false);
  stubResizeObserver();
  vi.mocked(Live2DCanvas).mockReturnValue(<div />);
  vi.mocked(fetchSignedUrl).mockResolvedValue("wss://el/x");
  useConversation.mockReturnValue({
    startSession,
    endSession,
    sendContextualUpdate,
    getOutputByteFrequencyData: () => new Uint8Array(),
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("LiveCall", () => {
  it("開いただけでは、外部を呼ばない", () => {
    render(<LiveCall />);
    expect(fetchSignedUrl).not.toHaveBeenCalled();
    expect(startSession).not.toHaveBeenCalled();
  });

  it.each([
    ["?theme=newyear", "2027-01-07T23:59:59+09:00", ["お正月", "済んだ"]],
    ["?theme=newyear", "2027-01-08T00:00:00+09:00", []],
    ["", "2027-01-03T12:00:00+09:00", []],
  ])(
    "/talk%s で %s につながった通話に渡す文は %j",
    async (search, now, contexts) => {
      window.history.replaceState(null, "", `/talk${search}`);
      vi.setSystemTime(now);
      render(<LiveCall />);
      await call();
      expect(sendContextualUpdate).not.toHaveBeenCalled();
      act(() => events().onConnect());
      act(() => events().onModeChange({ mode: "listening" }));
      act(() => events().onMessage({ role: "user", message: "もしもし" }));
      act(() =>
        events().onMessage({ role: "agent", message: "あけましておめでとう" }),
      );
      expect(sendContextualUpdate.mock.calls).toEqual(
        contexts.map((context) => [expect.stringContaining(context)]),
      );
    },
  );

  it("返事の全文を相手のことばと一緒に判定し、分かった気持ちの動きをする", async () => {
    vi.mocked(fetchEmotion).mockResolvedValue("joy");
    render(<LiveCall />);
    await call();
    expect(startSession).toHaveBeenCalledTimes(1);
    await act(async () => {
      events().onConnect();
      events().onMessage({ role: "user", message: "やったよ" });
      events().onModeChange({ mode: "speaking" });
      events().onMessage({ role: "agent", message: "すごいね" });
    });
    expect(vi.mocked(fetchEmotion).mock.calls[0][0]).toEqual({
      caller: "やったよ",
      reply: "すごいね",
    });
    expect(shown()?.motion).toEqual({ id: "joy_bounce", repeat: false });
  });

  it("相手が話し終わると視線を外し、声が出ると正面に戻す", async () => {
    render(<LiveCall />);
    expect(shown()?.gaze).toBe("front");
    await call();
    act(() => {
      events().onConnect();
      events().onMessage({ role: "user", message: "えきは？" });
    });
    expect(shown()?.gaze).toBe("thinking");
    act(() => events().onModeChange({ mode: "speaking" }));
    expect(shown()?.gaze).toBe("front");
  });

  it("つながる前に失敗したら、理由を出し、つなぎかけの会話も切る", async () => {
    render(<LiveCall />);
    await call();
    act(() => events().onError("マイクを使えません"));
    expect(screen.getByRole("alert")).toHaveTextContent("マイクを使えません");
    expect(endSession).toHaveBeenCalled();
  });

  it("切ってすぐかけ直すと、前の通話の声と文は出ない", async () => {
    render(<LiveCall />);
    await call();
    act(() => events().onConnect());
    await userEvent.click(screen.getByRole("button", { name: "切る" }));
    vi.mocked(fetchSignedUrl).mockReturnValue(new Promise(() => {}));
    await userEvent.click(screen.getByRole("button", { name: "かけ直す" }));
    const dialing = screen.getByRole("status").textContent ?? "";
    act(() => {
      events().onConnect();
      events().onModeChange({ mode: "speaking" });
      events().onMessage({ role: "agent", message: "前の通話" });
    });
    expect(screen.getByRole("status")).toHaveTextContent(dialing);
    expect(screen.queryByText(/前の通話/)).not.toBeInTheDocument();
    expect(fetchEmotion).not.toHaveBeenCalled();
  });
});
