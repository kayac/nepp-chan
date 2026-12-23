import { describe, expect, it } from "vitest";
import { isMissed, type ReplyTiming } from "./replyTiming";

describe("isMissed", () => {
  it.each<[string, Partial<ReplyTiming>, boolean]>([
    ["顔が出ないまま話し終わったら、間に合わなかった", { endedAt: 2000 }, true],
    ["まだ話していれば、間に合わなかったとしない", {}, false],
    [
      "顔が出ていれば、間に合わなかったとしない",
      { shownAt: 1500, endedAt: 2000 },
      false,
    ],
    [
      "割り込まれたら、間に合わなかったとしない",
      { endedAt: 2000, cut: true },
      false,
    ],
  ])("%s", (_, reply, missed) => {
    expect(isMissed({ id: 1, soundAt: 1000, ...reply })).toBe(missed);
  });
});
