import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const script: ReplayScript = {
    replies: [
      { parts: ["やったー", "すごい"], judged: "joy" },
      { parts: ["えっと"], judged: "unknown" },
      { parts: ["あれ"], judged: "failed" },
      { parts: ["うーん"], judged: "timeout" },
    ],
  };
  const ask = (reply: string) => {
    const request = new AbortController();
    const answered = vi.fn();
    const failed = vi.fn();
    void answerFromScript(script)({ reply }, request.signal).then(
      answered,
      failed,
    );
    return { answered, failed, giveUp: () => request.abort() };
  };

  it.each([
    ["やったーすごい", "joy"],
    ["えっと", null],
  ])("「%s」には、台本に書いた気持ち %s を返す", async (reply, emotion) => {
    const { answered } = ask(reply);
    await vi.runAllTimersAsync();
    expect(answered).toHaveBeenCalledWith(emotion);
  });

  it("失敗と書いた返事では、判定が失敗する", async () => {
    const { failed } = ask("あれ");
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledTimes(1);
  });

  it("時間切れの返事は、あきらめるまで返らない", async () => {
    const { answered, failed, giveUp } = ask("うーん");
    await vi.advanceTimersByTimeAsync(60_000);
    expect(answered).not.toHaveBeenCalled();
    expect(failed).not.toHaveBeenCalled();
    giveUp();
    await vi.runAllTimersAsync();
    expect(failed).toHaveBeenCalledTimes(1);
  });
});
