import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Motion } from "~/lib/live2d/createRig";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { fetchEmotion } from "../api";
import { ReplayCall } from "./ReplayCall";
import { openReplayVoice } from "./replayVoice";

vi.mock("~/components/live2d/Live2DCanvas", () => ({
  Live2DCanvas: ({ motion }: { motion: Motion | null }) => (
    <div data-testid="neppchan">{motion?.id}</div>
  ),
}));
vi.mock("./replayVoice", () => ({ openReplayVoice: vi.fn() }));
vi.mock("../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../api")>()),
  fetchEmotion: vi.fn(),
  fetchSignedUrl: vi.fn(),
}));

const voice = {
  speak: vi.fn(),
  hush: vi.fn(),
  close: vi.fn(),
  getOutputByteFrequencyData: () => new Uint8Array(1024),
};
const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const status = () => screen.getByRole("status").textContent;
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(openReplayVoice).mockReturnValue(voice);
  vi.useFakeTimers();
  stubReducedMotion(false);
  stubResizeObserver();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("ReplayCall", () => {
  it("外部を呼ばずに、最後の返事まで通り、相手が電話を切る", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(60_000);
    expect(status()).toBe("通話が終了しました");
    press("ふりかえる");
    const talk = within(screen.getByRole("dialog"));
    expect(talk.getAllByText("ねっぷちゃん")).toHaveLength(6);
    expect(talk.getAllByText("慰める")).toHaveLength(2);
    expect(fetchEmotion).not.toHaveBeenCalled();
  });

  it("間に合わない返事は、ふりかえりで分かる", async () => {
    render(<ReplayCall />);
    press("間に合わない");
    press("電話をかける");
    await wait(20_000);
    press("切る");
    press("ふりかえる");
    expect(screen.getAllByText("顔は間に合わず")).toHaveLength(1);
  });

  it("判定を待つあいだは、おだやかな顔で話す", async () => {
    render(<ReplayCall />);
    press("全文が遅い");
    press("電話をかける");
    await wait(4100);
    expect(status()).toBe("話しています");
    expect(screen.getByTestId("neppchan")).toHaveTextContent("serene");
    await wait(2500);
    expect(screen.getByTestId("neppchan")).toHaveTextContent("soothe");
  });

  it("会話のあとだけ、全部のことばをふりかえれて、かけ直すと消える", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(5000);
    expect(screen.queryByRole("button", { name: "ふりかえる" })).toBeNull();
    await wait(55_000);
    press("ふりかえる");
    const talk = within(screen.getByRole("dialog"));
    expect(talk.getAllByRole("listitem")).toHaveLength(11);
    press("閉じる");
    expect(screen.queryByRole("dialog")).toBeNull();
    press("かけ直す");
    press("切る");
    expect(screen.queryByRole("button", { name: "ふりかえる" })).toBeNull();
  });

  it("会話の途中で切ると、声も止まる", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(2500);
    press("切る");
    expect(status()).toBe("通話が終了しました");
    expect(voice.close).toHaveBeenCalled();
  });

  it("会話の途中で画面を離れても、声と台本が止まる", async () => {
    const { unmount } = render(<ReplayCall />);
    press("電話をかける");
    await wait(2500);
    unmount();
    await wait(60_000);
    expect(voice.close).toHaveBeenCalledTimes(1);
    expect(voice.speak).toHaveBeenCalledTimes(1);
  });

  it("試しの欄を隠せる", () => {
    render(<ReplayCall />);
    press("隠す");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });
});
