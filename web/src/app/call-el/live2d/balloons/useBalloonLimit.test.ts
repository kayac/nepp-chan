import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { lettersIn, useBalloonLimit } from "./useBalloonLimit";

describe("lettersIn", () => {
  it.each([
    ["広い帯は、15 文字 × 3 行まで", { width: 366, height: 400 }, false, 45],
    ["3 行がちょうど入る", { width: 366, height: 79.25 }, false, 45],
    ["360×640 で顔が沈んだ帯は 2 行", { width: 336, height: 59 }, false, 30],
    ["1 行も入らなくても 1 行ぶん", { width: 336, height: 5 }, false, 15],
    [
      "最新だけなら、半分の幅で 4 行まで",
      { width: 336, height: 400 },
      true,
      28,
    ],
    [
      "広い画面では、最新だけでも 280px まで",
      { width: 1000, height: 400 },
      true,
      60,
    ],
  ])("%s", (_, band, latestOnly, letters) => {
    expect(lettersIn(band, latestOnly)).toBe(letters);
  });
});

describe("useBalloonLimit", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("そのあいだに入った文字数の、いちばん少ない数を返す", () => {
    const resize = stubResizeObserver();
    const list = { current: document.createElement("ol") };
    const { result } = renderHook(() => useBalloonLimit(list, false));
    const start = performance.now();
    const heights = [100, 66, 100];
    for (const height of heights) {
      act(() => resize({ width: 336, height }));
      vi.advanceTimersByTime(1000);
    }
    const during = (from: number, until: number) =>
      result.current(start + from, start + until);
    expect(during(500, 900)).toBe(45);
    expect(during(500, 1500)).toBe(30);
    expect(during(500, Number.POSITIVE_INFINITY)).toBe(30);
    expect(during(2000, Number.POSITIVE_INFINITY)).toBe(45);
  });

  it("画面を回して幅が変わったら、前の幅で入った文字数は使わない", () => {
    const resize = stubResizeObserver();
    const list = { current: document.createElement("ol") };
    const { result } = renderHook(() => useBalloonLimit(list, true));
    const start = performance.now();
    act(() => resize({ width: 370, height: 111 }));
    vi.advanceTimersByTime(1000);
    act(() => resize({ width: 280, height: 95 }));
    expect(result.current(start, start + 500)).toBe(18);
  });

  it("並べ方が替わったら、前の並べ方で入った文字数は使わない", () => {
    const resize = stubResizeObserver();
    const list = { current: document.createElement("ol") };
    const { result, rerender } = renderHook(
      (latestOnly) => useBalloonLimit(list, latestOnly),
      { initialProps: false },
    );
    const start = performance.now();
    act(() => resize({ width: 366, height: 160 }));
    vi.advanceTimersByTime(1000);
    rerender(true);
    const band = { width: 366, height: 95 };
    act(() => resize(band));
    expect(result.current(start, start + 500)).toBe(lettersIn(band, true));
  });
});
