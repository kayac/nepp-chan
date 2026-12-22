import { EMOTIONS } from "@nepp-chan/shared/constants/emotions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  choiceAnswer,
  decision,
  doDecideMock,
} from "~/__tests__/helpers/jev-provider";

const { recordUsageMock } = vi.hoisted(() => ({ recordUsageMock: vi.fn() }));

vi.mock("~/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("~/services/analytics/llm-usage", () => ({
  newTurnId: () => "turn-1",
  recordUsageFromContext: recordUsageMock,
  runInBackground: vi.fn(),
}));
vi.mock(
  "@ai-sdk/typesafe-ai",
  () => import("~/__tests__/helpers/jev-provider"),
);

const { judgeEmotion } = await import("./emotion");

const env = { TYPESAFE_API_KEY: "k" } as unknown as CloudflareBindings;
const words = { reply: "やったー！うれしいな" };

const probabilities = (values: Record<string, number>) => ({
  ...Object.fromEntries(EMOTIONS.map((emotion) => [emotion, 0])),
  ...values,
});

beforeEach(() => {
  doDecideMock.mockReset();
  recordUsageMock.mockReset();
});

describe("judgeEmotion", () => {
  it("一覧のすべての感情から選ばせる", async () => {
    doDecideMock.mockResolvedValueOnce(
      decision({
        emotion: choiceAnswer("joy", probabilities({ joy: 0.9, shy: 0.1 })),
      }),
    );
    expect(await judgeEmotion({ env, words })).toBe("joy");
    const { questions } = doDecideMock.mock.calls[0][0];
    expect(Object.keys(questions.emotion.criteria).sort()).toEqual(
      [...EMOTIONS].sort(),
    );
  });

  it.each([
    [
      "相手のことばだけ",
      { caller: "ふざけんな" },
      [{ from: "電話の相手", text: "ふざけんな" }],
    ],
    [
      "せりふだけ",
      { reply: "ごめんね" },
      [{ from: "ねっぷちゃん", text: "ごめんね" }],
    ],
    [
      "両方",
      { caller: "ふざけんな", reply: "ごめんね" },
      [
        { from: "電話の相手", text: "ふざけんな" },
        { from: "ねっぷちゃん", text: "ごめんね" },
      ],
    ],
  ])("%sを、だれのことばか分かる形で渡す", async (_, spoken, expected) => {
    doDecideMock.mockResolvedValueOnce(
      decision({
        emotion: choiceAnswer("apology", probabilities({ apology: 1 })),
      }),
    );
    await judgeEmotion({ env, words: spoken });
    expect(doDecideMock.mock.calls[0][0].state).toEqual([
      { type: "json", value: expected },
    ]);
  });

  it.each([
    ["joy", 0.4, "joy"],
    ["joy", 0.39, null],
    ["neutral", 0.4, "neutral"],
    ["neutral", 0.39, null],
  ] as const)(
    "いちばん高い %s の確率が %f なら %s にする",
    async (top, value, expected) => {
      doDecideMock.mockResolvedValueOnce(
        decision({
          emotion: choiceAnswer(
            top,
            probabilities({ [top]: value, shy: 0.3, cheer: 0.7 - value }),
          ),
        }),
      );
      expect(await judgeEmotion({ env, words })).toBe(expected);
    },
  );

  it("鍵が無ければ Jev を呼ばずに null を返す", async () => {
    const noKey = {} as CloudflareBindings;
    expect(await judgeEmotion({ env: noKey, words })).toBeNull();
    expect(doDecideMock).not.toHaveBeenCalled();
  });

  it("Jev が失敗したら null を返す", async () => {
    doDecideMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await judgeEmotion({ env, words })).toBeNull();
  });

  it("利用記録に、通話の感情の判定だと分かる名前を付ける", async () => {
    doDecideMock.mockResolvedValueOnce(
      decision({ emotion: choiceAnswer("joy", probabilities({ joy: 1 })) }),
    );
    await judgeEmotion({ env, words });
    expect(recordUsageMock.mock.calls[0]?.[1]).toMatchObject({
      source: "intent-classify",
      agent: "call-emotion",
    });
  });
});
