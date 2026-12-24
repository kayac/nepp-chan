import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TalkLine } from "../talkLines";
import { LEAVING_MS } from "./balloons";
import { useBalloons } from "./useBalloons";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const CALLER_MS = 4080;

const caller = (id: number, text = "あ"): TalkLine => ({
  id,
  from: "caller",
  at: performance.now(),
  clock: Date.now(),
  text,
});
const speaking = (id: number, spoken = true): TalkLine => ({
  id,
  from: "reply",
  at: performance.now(),
  clock: Date.now(),
  spoken,
  text: "やあ",
  reply: { id, textAt: performance.now() },
});
const fits = () => 45;
const setup = (first: TalkLine[], latestOnly = false) => {
  const { result, rerender } = renderHook(
    (lines) => useBalloons(lines, fits, latestOnly),
    { initialProps: first },
  );
  return {
    rerender,
    shown: () =>
      result.current.map(({ balloon, stage }) => [balloon.key, stage]),
    wait: (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms)),
  };
};

describe("useBalloons", () => {
  it("届いたことばをすぐに出し、次の文は時間が来てから出す", async () => {
    const { shown, wait } = setup([caller(1, "あ。い。")]);
    expect(shown()).toEqual([["1-0", "shown"]]);
    await wait(400);
    expect(shown()).toEqual([
      ["1-0", "shown"],
      ["1-2", "shown"],
    ]);
  });

  it("時間が来たら消え始め、消えたら外す", async () => {
    const first = caller(1);
    const { shown, wait, rerender } = setup([first]);
    await wait(3000);
    rerender([first, caller(2)]);
    await wait(CALLER_MS - 3000 - 1);
    expect(shown()).toEqual([
      ["1-0", "shown"],
      ["2-0", "shown"],
    ]);
    await wait(1);
    expect(shown()[0]).toEqual(["1-0", "leaving"]);
    await wait(LEAVING_MS);
    expect(shown()).toEqual([["2-0", "shown"]]);
  });

  it("上に話し中の返事が残るあいだは、消えたものの場所を空けておく", async () => {
    const { shown, wait } = setup([speaking(1), caller(2)]);
    await wait(CALLER_MS);
    await wait(LEAVING_MS);
    expect(shown()).toEqual([
      ["1-0", "shown"],
      ["2-0", "gone"],
    ]);
  });

  it("声になる前の返事は出さない", () => {
    expect(setup([speaking(1, false)]).shown()).toEqual([]);
  });

  it("長い会話でも、新しい 8 つだけにする", () => {
    const lines = Array.from({ length: 20 }, (_, i) => caller(i));
    const { shown } = setup(lines);
    expect(shown()).toHaveLength(8);
    expect(shown().at(-1)).toEqual(["19-0", "shown"]);
  });

  it("最新だけのときは、もう出した中から左右 1 つずつにし、消えたら外す", async () => {
    const first = speaking(1);
    const { rerender, shown, wait } = setup([first], true);
    expect(shown()).toEqual([["1-0", "shown"]]);
    await wait(1000);
    rerender([first, speaking(2), caller(3, "あ。い。")]);
    expect(shown()).toEqual([
      ["2-0", "shown"],
      ["3-0", "shown"],
    ]);
    await wait(1000);
    expect(shown()[1]).toEqual(["3-2", "shown"]);
    await wait(3200);
    await wait(800);
    expect(shown()[1]).toEqual(["3-2", "leaving"]);
    await wait(LEAVING_MS / 2);
    await wait(LEAVING_MS / 2);
    expect(shown()).toEqual([["2-0", "shown"]]);
  });
});
