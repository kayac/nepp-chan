import { afterEach, describe, expect, it } from "vitest";
import { CALL_THEMES, currentCallTheme } from "./callTheme";

afterEach(() => window.history.replaceState(null, "", "/"));

describe("currentCallTheme", () => {
  it.each([
    ["", "usual"],
    ["?theme=newyear", "newyear"],
    ["?call=replay&theme=newyear", "newyear"],
    ["?theme=summer", "usual"],
    ["?theme=toString", "usual"],
  ] as const)("/talk%s は %s", (search, id) => {
    window.history.replaceState(null, "", `/talk${search}`);
    expect(currentCallTheme()).toBe(CALL_THEMES[id]);
  });
});
