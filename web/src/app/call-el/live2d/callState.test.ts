import { describe, expect, it } from "vitest";
import { MOTION_BY_ID } from "~/lib/live2d/rig/motions";
import { CALL_STATES, CALL_VIEWS, canHangUp, isConnected } from "./callState";

describe("通話の状態", () => {
  it.each([
    ["idle", false, false],
    ["connecting", false, true],
    ["listening", true, true],
    ["speaking", true, true],
    ["ended", false, false],
  ] as const)(
    "%s: つながっている=%s / 切れる=%s",
    (state, connected, hangUp) => {
      expect(isConnected(state)).toBe(connected);
      expect(canHangUp(state)).toBe(hangUp);
    },
  );

  it.each(CALL_STATES)("%s の動きがリグにある", (state) => {
    expect(MOTION_BY_ID.has(CALL_VIEWS[state].motion.id)).toBe(true);
  });
});
