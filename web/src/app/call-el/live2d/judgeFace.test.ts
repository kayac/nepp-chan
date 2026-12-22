import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { judgeFace } from "./judgeFace";

const ask = vi.fn();
const words = { reply: "やったー" };

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("judgeFace", () => {
  it.each([
    ["joy", "joy"],
    ["neutral", "neutral"],
    [null, "calm"],
  ])("判定が %s なら、%s の顔にする", async (emotion, face) => {
    ask.mockResolvedValue(emotion);
    expect(await judgeFace(words, ask)).toBe(face);
    expect(ask.mock.calls[0][0]).toEqual(words);
  });

  it("判定に失敗したら、理由を残して、おだやかな顔にする", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const error = new Error("500");
    ask.mockRejectedValue(error);
    expect(await judgeFace(words, ask)).toBe("calm");
    expect(log).toHaveBeenCalledWith(error);
  });

  it("2.5 秒待っても来なければあきらめ、おだやかな顔にする", async () => {
    ask.mockImplementation(
      (_, signal: AbortSignal) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    const judged = vi.fn();
    void judgeFace(words, ask).then(judged);
    await vi.advanceTimersByTimeAsync(2499);
    expect(judged).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(judged).toHaveBeenCalledWith("calm");
  });
});
