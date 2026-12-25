import { describe, expect, it } from "vitest";
import {
  endTagsOf,
  faceTagsOf,
  type ReplyLine,
  reviewTagsOf,
  type TalkLine,
} from "./talkLines";

const caller = (text: string): TalkLine => ({
  id: 1,
  from: "caller",
  at: 1000,
  clock: 0,
  text,
});
const reply = (
  timing: Partial<ReplyLine["reply"]> = {},
  line: Partial<ReplyLine> = {},
): ReplyLine => ({
  id: 2,
  from: "reply",
  at: 1000,
  clock: 0,
  spoken: true,
  text: "やあ",
  reply: { id: 1, ...timing },
  ...line,
});

describe("札", () => {
  it.each([
    ["見せた顔を付ける", { face: "joy", shownAt: 1 }, ["うれしい"]],
    ["ふつうの顔には付けない", { face: "neutral", shownAt: 1 }, []],
    ["見せていない顔には付けない", { face: "joy" }, []],
    [
      "割り込まれたら、途中までだったことも付ける",
      { face: "sad", shownAt: 1, cut: true },
      ["途中まで", "悲しい"],
    ],
  ] as const)("%s", (_, timing, tags) => {
    expect(reviewTagsOf(reply(timing))).toEqual(tags);
  });

  it("相手のことばには付けない", () => {
    expect(reviewTagsOf(caller("やあ"))).toEqual([]);
  });

  it("声になる前に終わった返事は、言ったことばと見分けられる", () => {
    expect(reviewTagsOf(reply({ cut: true }, { spoken: false }))).toEqual([
      "声になる前に終了",
    ]);
  });

  it("話し終えた扱いの返事でも、短く直されていれば途中までとする", () => {
    const line = reply(
      { endedAt: 2000, cut: false },
      { original: "やあ、げんき？" },
    );
    expect(reviewTagsOf(line)).toEqual(["途中まで"]);
  });

  it("顔が間に合わなかったことは、浮かべる札にはしない", () => {
    const line = reply({ face: "joy", endedAt: 2000 });
    expect([...endTagsOf(line), ...faceTagsOf(line)]).toEqual([]);
    expect(reviewTagsOf(line)).toEqual(["顔は間に合わず"]);
  });
});
