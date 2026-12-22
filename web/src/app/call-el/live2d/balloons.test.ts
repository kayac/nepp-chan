import { describe, expect, it } from "vitest";
import {
  type Balloon,
  balloonsOf,
  LEAVING_MS,
  nextChangeAt,
  stageAt,
} from "./balloons";
import type { ReplyLine, TalkLine } from "./talkLines";

const caller = (id: number, at: number, text: string): TalkLine => ({
  id,
  from: "caller",
  at,
  clock: 0,
  text,
});
const reply = (
  id: number,
  at: number,
  text: string | undefined,
  timing: Partial<ReplyLine["reply"]> = {},
): TalkLine => ({
  id,
  from: "reply",
  at,
  clock: 0,
  spoken: true,
  text,
  reply: { id, soundAt: at, ...(text && { textAt: at }), ...timing },
});

const LIMIT = 45;
const spread = (lines: TalkLine[], latestOnly = false) =>
  balloonsOf(lines, () => LIMIT, latestOnly);
const words = (balloons: Balloon[]) => balloons.map(({ words }) => words);
const times = (balloons: Balloon[]) => balloons.map(({ at }) => at);

// 声は かな 13 字と句点で 1.885 秒、2 文で 3.77 秒
const SENTENCE = "あいうえおかきくけこさしす。";
const READING_GAP = 600 + SENTENCE.length * 80;
const VOICE = 13 * 125 + 260;

describe("返事の文を出す時刻", () => {
  it("全文が来るまでは 1 つだけで、来たら同じ key のまま 1 文目に替わる", () => {
    const [waiting, ...rest] = spread([reply(1, 1000, undefined)]);
    expect(rest).toEqual([]);
    expect(waiting).toMatchObject({ words: undefined, at: 1000 });
    const [first] = spread([reply(1, 1000, SENTENCE.repeat(2))]);
    expect(first).toMatchObject({
      key: waiting.key,
      words: SENTENCE,
      at: 1000,
    });
  });

  it("話しているあいだは、声がその文に来たら出す", () => {
    expect(times(spread([reply(1, 1000, SENTENCE.repeat(3))]))).toEqual([
      1000,
      1000 + VOICE,
      1000 + VOICE * 2,
    ]);
  });

  it("全文が遅れたら、読める間を空けながら声に追いつく", () => {
    const line = reply(1, 1000, SENTENCE.repeat(3), { textAt: 4000 });
    expect(times(spread([line]))).toEqual([
      1000,
      4000 + READING_GAP,
      4000 + READING_GAP * 2,
    ]);
  });

  it.each([
    [
      "返事 5",
      79_858,
      82_366,
      84_099,
      "そうなんだ。それはよかったね。また教えてね。",
    ],
    ["返事 9", 138_890, 140_980, 141_463, "うん、またね。ばいばい。"],
  ])(
    "%s のように全文のあとすぐ終わっても、残りを出しきる",
    (_, soundAt, textAt, endedAt, text) => {
      const line = reply(1, soundAt, text, { textAt, endedAt, cut: false });
      const balloons = spread([line]);
      expect(words(balloons).join("")).toBe(text);
      expect(times(balloons).at(-1)).toBeLessThan(endedAt + 1500);
      for (const { at, leavesAt, words } of balloons)
        expect(leavesAt - Math.max(at, textAt)).toBeGreaterThanOrEqual(
          4000 + (words?.length ?? 0) * 80,
        );
    },
  );

  it("声が見積もりより早く終わったら、声の位置は待たない", () => {
    const balloons = spread([
      reply(1, 0, SENTENCE.repeat(4), { endedAt: 2000, cut: false }),
    ]);
    expect(times(balloons)).toEqual([
      0,
      VOICE,
      VOICE + READING_GAP,
      VOICE + READING_GAP * 2,
    ]);
  });

  it("話し終わって 5 秒を過ぎて届いた全文は出さない", () => {
    const line = reply(1, 0, SENTENCE, { endedAt: 1000, textAt: 6001 });
    expect(spread([line])).toMatchObject([
      { words: undefined, leavesAt: 6000 },
    ]);
  });
});

describe("割り込み", () => {
  it("まだ出していない文は出さず、最後に出た文を last にする", () => {
    const text = SENTENCE.repeat(4);
    const endedAt = VOICE + 100;
    const balloons = spread([reply(1, 0, text, { endedAt, cut: true })]);
    expect(balloons.map(({ first, last }) => [first, last])).toEqual([
      [true, false],
      [false, true],
    ]);
  });

  it("音の途切れのあいだの割り込みでも残りを出さず、途切れのあいだに出た文は残す", () => {
    const line = reply(1, 0, SENTENCE.repeat(4), {
      endedAt: VOICE - 100,
      cut: false,
    }) as ReplyLine;
    const balloons = spread([{ ...line, interruptedAt: VOICE + 100 }]);
    expect(times(balloons)).toEqual([0, VOICE]);
  });

  it("割り込みのあとに全文が届いたら、1 文目だけ出す", () => {
    const line = reply(1, 0, SENTENCE.repeat(3), {
      endedAt: 3000,
      textAt: 3500,
      cut: true,
    });
    expect(words(spread([line]))).toEqual([SENTENCE]);
  });
});

describe("言えた所までに直された文", () => {
  const original =
    "ちゃんとしらべてからおはなしすればよかったのに、あわててこたえちゃって、ほんとうにごめんなさい。";
  const said = (text: string) => {
    const line = reply(1, 0, text, { endedAt: 9000, cut: true }) as ReplyLine;
    return words(spread([{ ...line, original }]));
  };

  it("出した文の切れ目はそのままで、後ろだけが短くなる", () => {
    const [first] = said(original);
    expect(said(`${first}あわてて`)).toEqual([first, "あわてて"]);
    expect(said(first as string)).toEqual([first]);
  });

  it("後ろに「...」が付いていても、切れ目は動かさない", () => {
    const [first] = said(original);
    expect(said(`${first}あわてて...`)).toEqual([first, "あわてて"]);
  });

  it("元の文の頭と違えば、直された文を分け直す", () => {
    expect(said("うん。ごめんね。")).toEqual(["うん。", "ごめんね。"]);
  });
});

describe("順番", () => {
  it("相手が長く話しても、返事の「・・・」は 1 秒より長く待たせない", () => {
    const balloons = spread([
      caller(1, 0, SENTENCE.repeat(8)),
      reply(2, 800, undefined),
    ]);
    expect(balloons).toHaveLength(9);
    expect(balloons.at(-1)).toMatchObject({ words: undefined, at: 1800 });
    expect(times(balloons).slice(0, 4)).toEqual([0, 400, 800, 1200]);
  });

  it("前の返事の残りがあっても、次の返事は 1 秒より長く待たせない", () => {
    const balloons = spread([
      reply(1, 0, SENTENCE.repeat(6), { endedAt: 500, cut: false }),
      caller(2, 1500, "うん"),
      reply(3, 2500, undefined),
    ]);
    expect(balloons).toHaveLength(8);
    expect(times(balloons).slice(-2)).toEqual([2500, 2500]);
  });

  it("どの文も、前の行の文より先には出さない", () => {
    const balloons = spread([
      reply(1, 0, SENTENCE.repeat(3), { endedAt: 1000, cut: false }),
      reply(2, 1000, SENTENCE.repeat(2), { endedAt: 2000, cut: false }),
      caller(3, 2800, SENTENCE.repeat(2)),
      reply(4, 9000, SENTENCE.repeat(2)),
    ]);
    expect(times(balloons)).toEqual(times(balloons).toSorted((a, b) => a - b));
    expect(balloons.map(({ line }) => line.id)).toEqual([
      1, 1, 1, 2, 2, 3, 3, 4, 4,
    ]);
  });

  it("返事が続いても、次の返事を 1 秒より長く待たせない", () => {
    const balloons = spread([
      reply(1, 0, SENTENCE.repeat(6), { endedAt: 3000, cut: false }),
      reply(2, 3000, "つぎだよ。"),
    ]);
    expect(balloons).toHaveLength(7);
    expect(balloons.at(-1)).toMatchObject({ words: "つぎだよ。", at: 4000 });
  });

  it("返事の最中の相づちはすぐに出し、返事の続きをその下に出す", () => {
    const lines = [reply(1, 0, SENTENCE.repeat(3)), caller(2, 500, "うん")];
    expect(spread(lines).map(({ line, at }) => [line.id, at])).toEqual([
      [1, 0],
      [2, 500],
      [1, VOICE],
      [1, VOICE * 2],
    ]);
  });

  it("相づちのあとに返事が終わっても、出した相づちを動かさない", () => {
    const ended = { endedAt: 400, cut: false };
    const balloons = spread([
      reply(1, 0, SENTENCE.repeat(3), ended),
      caller(2, 500, "うん"),
    ]);
    expect(balloons[1]).toMatchObject({ words: "うん", at: 500 });
  });

  it("最新だけのときは左右で待ち合わせず、相手の文にも読める間を空ける", () => {
    const balloons = spread(
      [caller(1, 0, SENTENCE.repeat(3)), reply(2, 800, undefined)],
      true,
    );
    expect(balloons.map(({ line, at }) => [line.id, at])).toEqual([
      [2, 800],
      [1, 0],
      [1, READING_GAP],
      [1, READING_GAP * 2],
    ]);
  });
});

describe("最新だけのとき", () => {
  it("すぐに次の行が来ても、前の行の最後の文を読める間は替えない", () => {
    const balloons = spread(
      [caller(1, 0, SENTENCE), caller(2, 100, "うん。")],
      true,
    );
    expect(times(balloons)).toEqual([0, READING_GAP]);
  });

  it("全文がまだの返事は、次の返事を待たせない", () => {
    const balloons = spread(
      [reply(1, 0, undefined), reply(2, 900, SENTENCE)],
      true,
    );
    expect(times(balloons)).toEqual([0, 900]);
  });
});

describe("入る文字数", () => {
  it.each([false, true])(
    "次の返事が始まったあとに帯が低くなっても、前の文は分け直さない（最新だけ: %s）",
    (latestOnly) => {
      const lines = [caller(1, 0, "あ".repeat(20)), reply(2, 1000, undefined)];
      const balloons = balloonsOf(
        lines,
        (_, until) => (until > 1000 ? 15 : 45),
        latestOnly,
      );
      expect(balloons).toHaveLength(2);
    },
  );

  it("相づちのあとに帯が低くなったら、話している返事は分け直す", () => {
    const lines = [reply(1, 0, "あ".repeat(40)), caller(2, 500, "うん")];
    const limitDuring = (_: number, until: number) => (until > 500 ? 30 : 45);
    expect(balloonsOf(lines, limitDuring, false)).toHaveLength(3);
  });
});

describe("消える時刻", () => {
  it("話しているあいだは最後の文を残し、終わって 2 秒後までは消さない", () => {
    const text = SENTENCE.repeat(2);
    const [first, last] = spread([reply(1, 0, text)]);
    expect(first.leavesAt).toBe(4000 + SENTENCE.length * 80);
    expect(last.leavesAt).toBe(Number.POSITIVE_INFINITY);
    const ended = spread([reply(1, 0, text, { endedAt: 20_000, cut: false })]);
    expect(ended[1].leavesAt).toBe(22_000);
  });

  it("声が長くかかる文は、次の文が出るまで消さない", () => {
    const [first, second] = spread([
      reply(1, 0, `${"漢".repeat(40)}。${SENTENCE}`),
    ]);
    expect(second.at).toBe(40 * 250 + 260);
    expect(first.leavesAt).toBeGreaterThanOrEqual(second.at);
  });

  it("短い文が、前の長い文より先に消えない", () => {
    const [long, short] = spread([caller(1, 0, `${"あ".repeat(40)}。うん。`)]);
    expect(short.leavesAt).toBe(long.leavesAt);
  });

  it("出る・消え始める・消えるの変わり目を順に返す", () => {
    const balloons = spread([caller(1, 1000, "あ")]);
    const changes = [0, 1000, 5080, 5080 + LEAVING_MS];
    expect(changes.map((time) => stageAt(balloons[0], time))).toEqual([
      undefined,
      "shown",
      "leaving",
      "gone",
    ]);
    expect(changes.map((time) => nextChangeAt(balloons, time))).toEqual([
      1000,
      5080,
      5080 + LEAVING_MS,
      Number.POSITIVE_INFINITY,
    ]);
  });
});
