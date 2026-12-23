import { EMOTIONS } from "@nepp-chan/shared/constants/emotions";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  choiceAnswer,
  decision,
  doDecideMock,
} from "~/__tests__/helpers/jev-provider";

vi.mock("~/lib/logger", () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("~/services/analytics/llm-usage", () => ({
  newTurnId: () => "turn-1",
  recordUsageFromContext: vi.fn(),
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
});

describe("judgeEmotion", () => {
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

  it("判定に失敗したら null を返す", async () => {
    doDecideMock.mockRejectedValueOnce(new Error("timeout"));
    expect(await judgeEmotion({ env, words })).toBeNull();
  });
});
