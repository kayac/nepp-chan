import type { Emotion } from "@nepp-chan/shared/constants/emotions";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PAUSE_MS } from "./replyTiming";
import type { TalkLine } from "./talkLines";
import { useCall } from "./useCall";

const ask = vi.fn();
const line = {
  dial: vi.fn(),
  hangUp: vi.fn(),
  output: { getOutputByteFrequencyData: () => new Uint8Array() },
};

const repliesOf = (lines: TalkLine[]) =>
  lines
    .flatMap((line) => (line.from === "reply" ? [line.reply] : []))
    .sort((a, b) => a.id - b.id);

const setup = () => {
  const { result, unmount } = renderHook(() => useCall(ask));
  const { events, end } = result.current;
  const begin = () => result.current.begin(line);
  act(begin);
  act(events.onConnect);
  return {
    result,
    unmount,
    begin: () => act(begin),
    end: () => act(end),
    sound: () => act(() => events.onModeChange({ mode: "speaking" })),
    quiet: () => act(() => events.onModeChange({ mode: "listening" })),
    interrupt: () => act(events.onInterruption),
    correct: (original: string, corrected: string) =>
      act(() =>
        events.onAgentResponseCorrection({
          original_agent_response: original,
          corrected_agent_response: corrected,
        }),
      ),
    caller: (message: string) =>
      act(() => events.onMessage({ role: "user", message })),
    text: (message: string) =>
      act(async () => events.onMessage({ role: "agent", message })),
    error: (message: string) => act(() => events.onError(message)),
    disconnect: (event: Parameters<typeof events.onDisconnect>[0]) =>
      act(() => events.onDisconnect(event)),
    wait: (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms)),
    motion: () => result.current.motion?.id ?? null,
    answering: () => result.current.answering,
    reply: (i: number) => repliesOf(result.current.lines)[i],
    replies: () => repliesOf(result.current.lines),
    lines: () => result.current.lines,
    talk: () => result.current.lines.map(({ from, text }) => [from, text]),
  };
};

const answerLater = () => {
  let answer = (_: Emotion | null) => {};
  ask.mockReturnValueOnce(
    new Promise((resolve) => {
      answer = resolve;
    }),
  );
  return (emotion: Emotion | null) => act(async () => answer(emotion));
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

describe("電話の状態", () => {
  it("かけて、つながり、話して、聞き、切る", async () => {
    ask.mockResolvedValue("joy");
    const { result } = renderHook(() => useCall(ask));
    const { events, begin, end } = result.current;
    expect(result.current.state).toBe("idle");
    act(() => begin(line));
    expect(result.current.state).toBe("connecting");
    expect(line.dial).toHaveBeenCalledTimes(1);
    act(events.onConnect);
    expect(result.current.state).toBe("listening");
    act(() => events.onModeChange({ mode: "speaking" }));
    expect(result.current.state).toBe("speaking");
    act(() => events.onModeChange({ mode: "listening" }));
    act(() => vi.advanceTimersByTime(PAUSE_MS));
    expect(result.current.state).toBe("listening");
    expect(line.hangUp).not.toHaveBeenCalled();
    act(end);
    expect(result.current.state).toBe("ended");
    expect(line.hangUp).toHaveBeenCalledTimes(1);
  });

  it("相手が話し終わってから声が出るまでを、答えを考えるあいだとする", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    expect(call.answering()).toBe(false);
    call.caller("えきは？");
    expect(call.answering()).toBe(true);
    await call.text("えきはね");
    expect(call.answering()).toBe(true);
    call.sound();
    expect(call.answering()).toBe(false);
  });

  it("声が出ているあいだに届いた相づちでは、考え始めない", async () => {
    const call = setup();
    call.sound();
    call.caller("うん");
    call.quiet();
    await call.wait(PAUSE_MS);
    expect(call.answering()).toBe(false);
  });

  it("声が途切れた直後のことばでも考え始め、声が続けば正面に戻る", async () => {
    const call = setup();
    call.sound();
    call.quiet();
    call.caller("それで？");
    expect(call.answering()).toBe(true);
    call.sound();
    expect(call.answering()).toBe(false);
    call.quiet();
    call.caller("それで？");
    await call.wait(PAUSE_MS);
    expect(call.answering()).toBe(true);
  });

  it("割り込みの知らせより先にことばが届いても、考え始める", () => {
    const call = setup();
    call.sound();
    call.caller("やっぱりバスは？");
    expect(call.answering()).toBe(false);
    call.interrupt();
    expect(call.answering()).toBe(true);
  });

  it.each(["interrupt", "end"] as const)(
    "声が出る前に %s すると、考えるのをやめる",
    async (stop) => {
      ask.mockResolvedValue("joy");
      const call = setup();
      call.caller("えきは？");
      await call.text("えきはね");
      call[stop]();
      expect(call.answering()).toBe(false);
    },
  );

  it("画面を離れたら、電話も切る", () => {
    const call = setup();
    call.sound();
    call.quiet();
    call.unmount();
    expect(line.hangUp).toHaveBeenCalledTimes(1);
  });

  it("相手が切ったら終わる", () => {
    const call = setup();
    call.disconnect({ reason: "agent" });
    expect(call.result.current).toMatchObject({ state: "ended", error: null });
  });

  it("接続が落ちたら、理由を出して終わる", () => {
    const call = setup();
    call.disconnect({ reason: "error", message: "closed" });
    expect(call.result.current.state).toBe("ended");
    expect(call.result.current.error).toContain("closed");
  });

  it("つながる前のエラーでは終わり、つながったあとは続く", () => {
    const call = setup();
    call.error("会話の途中のエラー");
    expect(call.result.current).toMatchObject({
      state: "listening",
      error: "会話の途中のエラー",
    });
    call.end();
    call.begin();
    expect(call.result.current.error).toBeNull();
    call.error("つながらない");
    expect(call.result.current).toMatchObject({
      state: "ended",
      error: "つながらない",
    });
    expect(line.hangUp).toHaveBeenCalledTimes(2);
  });

  it("切ったあとに届いた音では、話し始めない", () => {
    const call = setup();
    call.end();
    call.sound();
    expect(call.result.current.state).toBe("ended");
  });
});

describe("表情", () => {
  it("全文が届いてから、直前の相手のことばと一緒に判定する", async () => {
    ask.mockResolvedValue("comfort");
    const call = setup();
    call.caller("犬が");
    call.caller("死んじゃった");
    call.sound();
    expect(ask).not.toHaveBeenCalled();
    expect(call.motion()).toBe("serene");
    await call.text("さみしいね");
    expect(ask.mock.calls[0][0]).toEqual({
      caller: "犬が 死んじゃった",
      reply: "さみしいね",
    });
    expect(call.motion()).toBe("soothe");
  });

  it("答えたことばは、次の判定に持ち越さない", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    call.caller("やあ");
    call.sound();
    await call.text("やあ！");
    call.quiet();
    await call.wait(PAUSE_MS);
    call.caller("元気？");
    call.sound();
    await call.text("元気だよ");
    expect(ask.mock.calls[1][0].caller).toBe("元気？");
  });

  it("長すぎる文は、後ろの 1000 文字だけを送る", async () => {
    ask.mockResolvedValue(null);
    const call = setup();
    call.sound();
    await call.text(`${"あ".repeat(1000)}い`);
    const { reply, caller } = ask.mock.calls[0][0];
    expect(reply).toHaveLength(1000);
    expect(reply.endsWith("い")).toBe(true);
    expect(caller).toBeUndefined();
  });

  it("うれしい顔は 1 回で戻り、悲しい顔は話し終わるまで続く", async () => {
    ask.mockResolvedValueOnce("joy").mockResolvedValueOnce("sad");
    const call = setup();
    call.sound();
    await call.text("やったー");
    expect(call.motion()).toBe("joy_bounce");
    await call.wait(3000);
    expect(call.motion()).toBeNull();
    call.quiet();
    await call.wait(PAUSE_MS);
    call.sound();
    await call.text("さみしいよ");
    await call.wait(30_000);
    expect(call.motion()).toBe("sorrow");
    call.quiet();
    await call.wait(PAUSE_MS);
    expect(call.motion()).toBeNull();
  });

  it("短い音の途切れでは、話している状態も顔も続く", async () => {
    ask.mockResolvedValue("serious");
    const call = setup();
    call.sound();
    await call.text("あぶないよ");
    call.quiet();
    await call.wait(PAUSE_MS - 1);
    call.sound();
    await call.wait(PAUSE_MS * 3);
    expect(call.result.current.state).toBe("speaking");
    expect(call.motion()).toBe("grave");
    expect(call.replies()).toHaveLength(1);
  });

  it("途切れのあいだに届いた判定も、話の続きで見せる", async () => {
    const answer = answerLater();
    const call = setup();
    call.sound();
    await call.text("あぶないよ");
    call.quiet();
    await answer("serious");
    expect(call.motion()).toBe("grave");
  });

  it("全文と判定が音より先なら、話し始めに見せる", async () => {
    ask.mockResolvedValue("sad");
    const call = setup();
    await call.text("さみしいよ");
    expect(call.motion()).toBeNull();
    call.sound();
    expect(call.motion()).toBe("sorrow");
    expect(call.replies()).toHaveLength(1);
  });

  it("話し終わったあとに届いた判定は見せず、間に合わなかったと記録する", async () => {
    const answer = answerLater();
    const call = setup();
    call.sound();
    await call.text("そうなんだ");
    call.quiet();
    await call.wait(PAUSE_MS);
    await answer("sad");
    expect(call.motion()).toBeNull();
    expect(call.reply(0)).toMatchObject({ face: "sad" });
    expect(call.reply(0).shownAt).toBeUndefined();
  });

  it("話し終わったあとに届いた全文は、判定せずにその返事の分とする", async () => {
    const call = setup();
    call.sound();
    call.quiet();
    await call.wait(PAUSE_MS);
    await call.text("そうなんだ");
    expect(ask).not.toHaveBeenCalled();
    expect(call.replies()).toHaveLength(1);
    expect(call.reply(0).textAt).toBeDefined();
  });

  it("前の返事の全文が届かないまま相手が話したら、次の全文は次の返事の分とする", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    call.sound();
    call.interrupt();
    call.caller("やっぱりいいや");
    await call.text("うん！");
    call.sound();
    expect(call.motion()).toBe("joy_bounce");
    expect(call.replies()).toHaveLength(2);
  });

  it("音が途切れずに次の返事へ移ったら、次の顔に替わる", async () => {
    ask.mockResolvedValueOnce("thinking").mockResolvedValueOnce("letdown");
    const call = setup();
    call.sound();
    await call.text("調べてみるね");
    await call.text("お休みだった");
    expect(call.motion()).toBe("letdown");
    expect(call.result.current.state).toBe("speaking");
    expect(call.reply(0).endedAt).toBeDefined();
    expect(call.reply(1).soundAt).toBeUndefined();
    call.quiet();
    await call.wait(PAUSE_MS);
    expect(call.result.current.state).toBe("listening");
  });

  it("音が途切れずに次の返事へ移っても、判定を待つあいだはおだやかな顔にする", async () => {
    ask.mockResolvedValueOnce("sad");
    const call = setup();
    call.sound();
    await call.text("かなしいね");
    answerLater();
    await call.text("でもね");
    expect(call.motion()).toBe("serene");
  });

  it("途切れのあいだに次の全文が届いたら、次の音まで顔を待つ", async () => {
    ask.mockResolvedValueOnce("thinking").mockResolvedValueOnce("letdown");
    const call = setup();
    call.sound();
    await call.text("調べてみるね");
    call.quiet();
    await call.text("お休みだった");
    expect(call.result.current.state).toBe("listening");
    await call.wait(PAUSE_MS * 2);
    call.sound();
    expect(call.motion()).toBe("letdown");
    expect(call.replies()).toHaveLength(2);
  });

  it("割り込まれたら、待たずに聞く顔へ戻る", async () => {
    ask.mockResolvedValue("sad");
    const call = setup();
    call.sound();
    await call.text("さみしいよ");
    call.interrupt();
    expect(call.result.current.state).toBe("listening");
    expect(call.motion()).toBeNull();
    expect(call.reply(0).cut).toBe(true);
  });

  it("音が出る前に割り込まれた返事の顔を、次の返事で見せない", async () => {
    ask.mockResolvedValue("sad");
    const call = setup();
    await call.text("さみしいよ");
    call.interrupt();
    call.sound();
    expect(call.motion()).toBe("serene");
    expect(call.reply(0).cut).toBe(true);
    expect(call.reply(0).soundAt).toBeUndefined();
    expect(call.reply(1).soundAt).toBeDefined();
  });

  it("音が途切れてすぐ電話が切れても、話し終えた返事は途中で終わった扱いにしない", async () => {
    const call = setup();
    call.sound();
    await call.wait(1000);
    call.quiet();
    await call.wait(300);
    call.disconnect({ reason: "agent" });
    const { cut, soundAt = 0, endedAt = 0 } = call.reply(0);
    expect(cut).toBe(false);
    expect(endedAt - soundAt).toBe(1000);
  });

  it("前の通話の判定は、かけ直した通話に出さない", async () => {
    const answer = answerLater();
    const call = setup();
    call.sound();
    await call.text("さみしいよ");
    call.end();
    call.begin();
    call.sound();
    await answer("sad");
    expect(call.motion()).toBe("serene");
  });
});

describe("判定できなかったとき", () => {
  const silence = (_: unknown, signal: AbortSignal) =>
    new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new Error("aborted")));
    });

  it.each([
    ["自信が無い", () => Promise.resolve(null)],
    ["失敗", () => Promise.reject(new Error("500"))],
    ["時間切れ", silence],
  ])("%sなら、おだやかな顔にする", async (_, response) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ask.mockImplementation(response);
    const call = setup();
    call.sound();
    await call.text("えっと");
    await call.wait(2500);
    expect(call.reply(0)).toMatchObject({ face: "calm" });
    expect(call.motion()).toBe("serene");
  });
});

describe("判定を待つあいだの顔", () => {
  it("前の返事の顔に関わらず、おだやかな顔にする", async () => {
    ask.mockResolvedValueOnce("sad");
    const call = setup();
    call.sound();
    expect(call.motion()).toBe("serene");
    await call.text("さみしいよ");
    call.quiet();
    await call.wait(PAUSE_MS);
    call.sound();
    expect(call.motion()).toBe("serene");
    expect(call.reply(1).shownAt).toBeUndefined();
  });

  it("「ふつう」と分かったら、おだやかな顔をやめる", async () => {
    ask.mockResolvedValueOnce("neutral");
    const call = setup();
    call.sound();
    await call.text("うん");
    expect(call.motion()).toBeNull();
  });
});

describe("会話のことば", () => {
  it("だれが何を言ったかを、順に残す", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    call.caller("やあ");
    call.sound();
    expect(call.talk()).toEqual([
      ["caller", "やあ"],
      ["reply", undefined],
    ]);
    await call.text("やあ！");
    expect(call.talk()[1]).toEqual(["reply", "やあ！"]);
    expect(call.lines()[1]).toMatchObject({
      spoken: true,
      reply: { face: "joy" },
    });
  });

  it("全文が先に届いた返事は、声が出たときに言ったことにする", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    await call.text("やあ！");
    expect(call.lines()[0]).toMatchObject({ spoken: false });
    await call.wait(100);
    call.caller("もしもし");
    await call.wait(100);
    call.sound();
    expect(call.talk()).toEqual([
      ["caller", "もしもし"],
      ["reply", "やあ！"],
    ]);
    expect(call.lines()[1]).toMatchObject({ spoken: true });
  });

  it("割り込まれた返事は、あとで届いた言えた所までの文に替える", async () => {
    ask.mockResolvedValue("guide");
    const call = setup();
    call.sound();
    await call.text("まっすぐ行って、右だよ");
    call.interrupt();
    call.correct(" まっすぐ行って、右だよ", "まっすぐ行って ");
    expect(call.talk()).toEqual([["reply", "まっすぐ行って"]]);
    expect(call.lines()[0]).toMatchObject({ reply: { cut: true } });
  });

  it("音の途切れのあいだに割り込まれても、短く直されたら途中までとする", async () => {
    ask.mockResolvedValue("guide");
    const call = setup();
    call.sound();
    await call.text("まっすぐ行って、右だよ");
    call.quiet();
    call.interrupt();
    call.correct("まっすぐ行って、右だよ", "まっすぐ行って");
    expect(call.lines()[0]).toMatchObject({
      text: "まっすぐ行って",
      original: "まっすぐ行って、右だよ",
    });
    expect(call.reply(0).cut).toBe(false);
  });

  it("割り込まれた時刻を残し、言い終えたあとや電話を切ったときには付けない", async () => {
    ask.mockResolvedValue("guide");
    const call = setup();
    call.sound();
    await call.text("まっすぐ行って、右だよ");
    call.quiet();
    await call.wait(300);
    const interruptedAt = performance.now();
    call.interrupt();
    expect(call.lines()[0]).toMatchObject({ interruptedAt });
    call.sound();
    call.end();
    expect(call.lines()[1]).not.toHaveProperty("interruptedAt");
  });

  it("同じ文が 2 つあれば、新しいほうを直す", async () => {
    ask.mockResolvedValue("joy");
    const call = setup();
    for (let i = 0; i < 2; i++) {
      call.sound();
      await call.text("うんうん");
      call.interrupt();
    }
    call.correct("うんうん", "うん");
    expect(call.talk()).toEqual([
      ["reply", "うんうん"],
      ["reply", "うん"],
    ]);
  });

  it.each([
    ["元の文が見つからない", "ちがう文", "ちがう"],
    ["直した文が空", "やあ！", " "],
  ])("%sときは、そのままにする", async (_, original, corrected) => {
    ask.mockResolvedValue("joy");
    const call = setup();
    call.sound();
    await call.text("やあ！");
    call.correct(original, corrected);
    expect(call.talk()).toEqual([["reply", "やあ！"]]);
  });

  it("切ったあとも残り、かけ直すと消える", () => {
    const call = setup();
    call.caller("やあ");
    call.end();
    expect(call.talk()).toEqual([["caller", "やあ"]]);
    call.begin();
    expect(call.talk()).toEqual([]);
  });
});
