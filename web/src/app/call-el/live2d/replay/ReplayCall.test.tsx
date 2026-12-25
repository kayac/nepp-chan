import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Motion } from "~/lib/live2d/createRig";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { fetchEmotion, fetchSignedUrl } from "../../api";
import { ReplayCall } from "./ReplayCall";
import { REPLAY_SCRIPTS } from "./replayScripts";
import { openReplayVoice } from "./replayVoice";

vi.mock("~/components/live2d/Live2DCanvas", () => ({
  Live2DCanvas: ({ motion }: { motion: Motion | null }) => (
    <div data-testid="neppchan">{motion?.id}</div>
  ),
}));
vi.mock("./replayVoice", () => ({ openReplayVoice: vi.fn() }));
vi.mock("../../api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../api")>()),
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
  it("台本の最後まで通ると、相手が電話を切る", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(60_000);
    expect(status()).toBe("通話が終了しました");
  });

  it("通話の接続も気持ちの判定も、外部を呼ばない", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(60_000);
    expect(fetchSignedUrl).not.toHaveBeenCalled();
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

  it("判定を待つあいだはおだやかな顔で話し、分かったらその顔に替える", async () => {
    render(<ReplayCall />);
    press("全文が遅い");
    press("電話をかける");
    await wait(4100);
    expect(status()).toBe("話しています");
    expect(screen.getByTestId("neppchan")).toHaveTextContent("serene");
    await wait(2500);
    expect(screen.getByTestId("neppchan")).toHaveTextContent("soothe");
  });

  it("通話中とかけ直したあとは、ふりかえれない", async () => {
    render(<ReplayCall />);
    press("電話をかける");
    await wait(5000);
    expect(screen.queryByRole("button", { name: "ふりかえる" })).toBeNull();
    await wait(55_000);
    expect(screen.getByRole("button", { name: "ふりかえる" })).toBeVisible();
    press("かけ直す");
    press("切る");
    expect(screen.queryByRole("button", { name: "ふりかえる" })).toBeNull();
  });

  it("ふりかえりには、相手と返事の全部のことばが並ぶ", async () => {
    const { replies } = REPLAY_SCRIPTS.everyday;
    const asked = replies.filter((reply) => "caller" in reply);
    render(<ReplayCall />);
    press("電話をかける");
    await wait(60_000);
    press("ふりかえる");
    const talk = within(screen.getByRole("dialog"));
    expect(talk.getAllByRole("listitem")).toHaveLength(
      asked.length + replies.length,
    );
    press("閉じる");
    expect(screen.queryByRole("dialog")).toBeNull();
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
