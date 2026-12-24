import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { useScreenShape } from "./useScreenShape";

afterEach(() => vi.unstubAllGlobals());

it("通話画面の大きさが変わったら、画面の形も変える", () => {
  const resize = stubResizeObserver();
  const area = { current: document.createElement("div") };
  const { result } = renderHook(() => useScreenShape(area));
  act(() => resize({ width: 844, height: 390 }));
  expect(result.current).toBe("landscape");
  act(() => resize({ width: 390, height: 844 }));
  expect(result.current).toBe("large");
});
