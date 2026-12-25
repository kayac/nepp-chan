import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CallState } from "../callState";
import { formatCallDuration, useCallDuration } from "./useCallDuration";

describe("formatCallDuration", () => {
  it.each([
    [0, "00:00"],
    [59, "00:59"],
    [60, "01:00"],
    [3599, "59:59"],
    [3600, "1:00:00"],
    [3725, "1:02:05"],
  ])("%s 秒は %s", (seconds, expected) => {
    expect(formatCallDuration(seconds)).toBe(expected);
  });
});

describe("useCallDuration", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const setup = (initial: CallState) =>
    renderHook(({ state }) => useCallDuration(state), {
      initialProps: { state: initial },
    });
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it("呼び出し中は数えず、つながってから数える", () => {
    const { result, rerender } = setup("connecting");
    pass(5000);
    expect(result.current).toBe(0);
    rerender({ state: "listening" });
    pass(3000);
    expect(result.current).toBe(3);
  });

  it("聞く・話すが入れ替わっても数え続ける", () => {
    const { result, rerender } = setup("listening");
    pass(2000);
    rerender({ state: "speaking" });
    pass(2000);
    expect(result.current).toBe(4);
  });

  it("切れたら最後の値を保ち、かけ直すと 0 に戻る", () => {
    const { result, rerender } = setup("speaking");
    pass(4000);
    rerender({ state: "ended" });
    pass(4000);
    expect(result.current).toBe(4);
    rerender({ state: "connecting" });
    expect(result.current).toBe(0);
  });
});
