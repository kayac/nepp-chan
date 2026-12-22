import { describe, expect, it } from "vitest";
import {
  answerFromScript,
  planReplay,
  type ReplayScript,
  spokenMs,
} from "./replayScripts";

const order = (script: ReplayScript) =>
  planReplay(script).map(({ type }) => type);
const at = (script: ReplayScript, type: string) =>
  planReplay(script).find((step) => step.type === type)?.at ?? Number.NaN;

describe("planReplay", () => {
  const reply: ReplayScript["replies"][number] = {
    parts: ["やあ"],
    judged: "joy",
  };

  it("つながり、相手が話し、音のあとに全文が届き、音が終わる", () => {
    const script: ReplayScript = {
      agentHangsUp: true,
      replies: [{ ...reply, caller: "もしもし", parts: ["やあ、げんき？"] }],
    };
    expect(order(script)).toEqual([
      "connect",
      "caller",
      "sound",
      "text",
      "quiet",
      "hangUp",
    ]);
    expect(at(script, "quiet") - at(script, "sound")).toBeCloseTo(
      spokenMs("やあ、げんき？"),
    );
  });

  it("全文を音より先にできる", () => {
    const script: ReplayScript = {
      replies: [{ ...reply, textAfter: -500 }],
    };
    expect(order(script)).toEqual(["connect", "text", "sound", "quiet"]);
    expect(at(script, "sound") - at(script, "text")).toBe(500);
  });

  it("分けた文のあいだで、音が途切れる", () => {
    const script: ReplayScript = {
      replies: [{ ...reply, parts: ["あぶないよ。", "にげて。"] }],
    };
    expect(order(script)).toEqual([
      "connect",
      "sound",
      "text",
      "quiet",
      "sound",
      "quiet",
    ]);
  });

  it("割り込まれたら、そこから先の音と全文は無い", () => {
    const script: ReplayScript = {
      replies: [
        {
          ...reply,
          parts: ["ながい ながい おはなし"],
          textAfter: 1000,
          interruptedAfter: 500,
        },
      ],
    };
    expect(order(script)).toEqual(["connect", "sound", "interrupt"]);
  });

  it("割り込まれたあとに、言えた所までに直した文が届く", () => {
    const script: ReplayScript = {
      replies: [
        {
          ...reply,
          parts: ["ながい ながい おはなし"],
          interruptedAfter: 500,
          corrected: "ながい",
        },
      ],
    };
    expect(planReplay(script).at(-1)).toMatchObject({
      type: "correct",
      text: "ながい ながい おはなし",
      corrected: "ながい",
    });
  });
});

describe("answerFromScript", () => {
  const script: ReplayScript = {
    replies: [
      { parts: ["やったー", "すごい"], judged: "joy" },
      { parts: ["えっと"], judged: "unknown" },
      { parts: ["あれ"], judged: "failed" },
      { parts: ["うーん"], judged: "timeout" },
    ],
  };
  const answer = (reply: string, signal = new AbortController().signal) =>
    answerFromScript(script)({ reply }, signal);

  it("台本の気持ちを返す", async () => {
    await expect(answer("やったーすごい")).resolves.toBe("joy");
    await expect(answer("えっと")).resolves.toBeNull();
    await expect(answer("あれ")).rejects.toThrow();
  });

  it("時間切れの返事は、あきらめるまで返らない", async () => {
    const request = new AbortController();
    const waiting = answer("うーん", request.signal);
    request.abort();
    await expect(waiting).rejects.toThrow("aborted");
  });
});
