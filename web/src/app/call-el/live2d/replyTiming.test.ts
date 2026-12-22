import { describe, expect, it } from "vitest";
import { isMissed, type ReplyTiming } from "./replyTiming";

describe("isMissed", () => {
  it.each<[string, Partial<ReplyTiming>, boolean]>([
    ["顔が出ないまま話し終わった", { endedAt: 2000 }, true],
    ["まだ話している", {}, false],
    ["顔が出た", { shownAt: 1500, endedAt: 2000 }, false],
    ["割り込まれた", { endedAt: 2000, cut: true }, false],
  ])("%s", (_, reply, missed) => {
    expect(isMissed({ id: 1, soundAt: 1000, ...reply })).toBe(missed);
  });
});
