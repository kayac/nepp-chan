import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useMediaQuery } from "./useMediaQuery";

const stubMedia = (matches: boolean) => {
  const listeners = new Set<() => void>();
  const media = {
    matches,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  };
  vi.stubGlobal("matchMedia", () => media);
  return {
    listeners,
    change: (next: boolean) => {
      media.matches = next;
      for (const fn of listeners) fn();
    },
  };
};

afterEach(() => vi.unstubAllGlobals());

describe("useMediaQuery", () => {
  it("表示中に当てはまるかが変わると追従する", () => {
    const media = stubMedia(false);
    const { result } = renderHook(() => useMediaQuery("(max-height: 840px)"));
    expect(result.current).toBe(false);
    act(() => media.change(true));
    expect(result.current).toBe(true);
  });

  it("画面を離れると監視をやめる", () => {
    const media = stubMedia(true);
    const { unmount } = renderHook(() => useMediaQuery("(max-height: 840px)"));
    expect(media.listeners.size).toBe(1);
    unmount();
    expect(media.listeners.size).toBe(0);
  });
});
