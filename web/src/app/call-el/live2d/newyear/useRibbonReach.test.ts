import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { reachOf } from "./artFrame";
import { useRibbonReach } from "./useRibbonReach";

afterEach(() => vi.unstubAllGlobals());

const placedAt = (rect: () => DOMRect) => ({
  current: Object.assign(document.createElement("div"), {
    getBoundingClientRect: rect,
  }),
});

it("画面の幅が変わるたびに、左右の端までの長さを測り直す", () => {
  const resize = stubResizeObserver();
  const frameRect = new DOMRect(200, 0, 400, 400);
  let pageRect = new DOMRect();
  const page = placedAt(() => pageRect);
  const frame = placedAt(() => frameRect);
  const { result } = renderHook(() => useRibbonReach(page, frame));
  for (const width of [1100, 700]) {
    pageRect = new DOMRect(0, 0, width, 0);
    act(() => resize({ width, height: 0 }));
    expect(result.current).toEqual(reachOf(frameRect, pageRect));
  }
});
