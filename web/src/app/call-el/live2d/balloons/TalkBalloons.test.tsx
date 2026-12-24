import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import type { TalkLine } from "../talkLines";
import { TalkBalloons } from "./TalkBalloons";

const show = (lines: TalkLine[], compact = false) =>
  render(<TalkBalloons lines={lines} compact={compact} />);
const texts = () =>
  screen.queryAllByRole("listitem").map((row) => row.textContent);

const caller = (id: number, text: string): TalkLine => ({
  id,
  from: "caller",
  at: performance.now(),
  clock: Date.now(),
  text,
});
const reply = (id: number, text?: string): TalkLine => ({
  id,
  from: "reply",
  at: performance.now(),
  clock: Date.now(),
  spoken: true,
  text,
  reply: {
    id,
    ...(text && { textAt: performance.now(), face: "joy", shownAt: 1 }),
  },
});

let resize: ReturnType<typeof stubResizeObserver>;

beforeEach(() => {
  stubReducedMotion(false);
  resize = stubResizeObserver();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("TalkBalloons", () => {
  it("声が出たら「・・・」を出し、全文が届いたら同じ場所で文と顔の札に替える", () => {
    const { rerender } = show([caller(1, "やったよ"), reply(2)]);
    expect(texts()).toEqual(["やったよ", "・・・"]);
    const row = screen.getAllByRole("listitem")[1];
    rerender(
      <TalkBalloons
        compact={false}
        lines={[caller(1, "やったよ"), reply(2, "すごい！")]}
      />,
    );
    expect(texts()).toEqual(["やったよ", "すごい！うれしい"]);
    expect(screen.getAllByRole("listitem")[1]).toBe(row);
  });

  it("「視差効果を減らす」では、左右とも最新の 1 つだけにする", () => {
    stubReducedMotion(true);
    vi.useFakeTimers();
    const earlier = caller(1, "ねえ");
    vi.advanceTimersByTime(1000);
    show([earlier, reply(2, "なあに"), caller(3, "えっとね")]);
    expect(texts()).toEqual(["なあにうれしい", "えっとね"]);
  });

  it("背の低い画面では、すぐに返事が来ても相手の文を押し出さず、読み終わるころに次の文へ替える", async () => {
    vi.useFakeTimers();
    const talk = caller(1, "あのね。きいてね。");
    const { rerender } = show([talk], true);
    await act(() => vi.advanceTimersByTimeAsync(800));
    rerender(<TalkBalloons compact lines={[talk, reply(2)]} />);
    expect(texts()).toEqual(["・・・", "あのね。"]);
    await act(() => vi.advanceTimersByTimeAsync(200));
    expect(texts()).toEqual(["・・・", "きいてね。"]);
    await act(() => vi.advanceTimersByTimeAsync(4000));
    expect(texts()).toEqual(["・・・", "きいてね。"]);
  });

  it("帯が低くなったら、入る行数に合わせて文を分け直す", () => {
    const text =
      "音威子府村は森と川に囲まれた小さな村で、冬になると雪がたくさん積もるんだよ。";
    const line = reply(1, text);
    show([line]);
    expect(texts()).toEqual([`${text}うれしい`]);
    act(() => resize({ width: 336, height: 66 }));
    expect(texts()).toEqual([
      "音威子府村は森と川に囲まれた小さな村で、うれしい",
    ]);
  });

  const cutReply = (at: number): TalkLine => ({
    id: 1,
    from: "reply",
    at,
    clock: 0,
    spoken: true,
    text: "うん。そうだよ。またね。",
    reply: {
      id: 1,
      textAt: at,
      endedAt: at + 1500,
      cut: true,
      face: "joy",
      shownAt: at,
    },
  });

  it.each([
    [
      "初めの文に顔、終わりの文に途中まで",
      { reducedMotion: false, compact: false },
      ["うん。うれしい", "そうだよ。途中まで"],
    ],
    [
      "「視差効果を減らす」では、最後の文に両方",
      { reducedMotion: true, compact: false },
      ["そうだよ。途中までうれしい"],
    ],
    [
      "背の低い画面では、途中までだけ",
      { reducedMotion: false, compact: true },
      ["そうだよ。途中まで"],
    ],
  ])(
    "割り込まれた返事には、%sの札を付ける",
    async (_, { reducedMotion, compact }, expected) => {
      vi.useFakeTimers();
      stubReducedMotion(reducedMotion);
      show([cutReply(performance.now())], compact);
      await act(() => vi.advanceTimersByTimeAsync(2000));
      expect(texts()).toEqual(expected);
    },
  );
});
