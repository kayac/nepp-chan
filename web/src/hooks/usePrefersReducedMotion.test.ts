import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubMediaQuery } from "~/test/stubMediaQuery";
import { usePrefersReducedMotion } from "./usePrefersReducedMotion";

afterEach(() => vi.unstubAllGlobals());

describe("usePrefersReducedMotion", () => {
  it.each([true, false])("「視差効果を減らす」の設定を返す: %s", (reduced) => {
    stubMediaQuery(
      (query) => query === "(prefers-reduced-motion: reduce)" && reduced,
    );
    const { result } = renderHook(() => usePrefersReducedMotion());
    expect(result.current).toBe(reduced);
  });
});
