import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useEmotion } from "./useEmotion";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const setup = () => renderHook(() => useEmotion()).result;
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("useEmotion", () => {
  it("1 回だけの動きは、動きの長さで終わる", () => {
    const result = setup();
    act(() => result.current.express("greeting"));
    wait(2799);
    expect(result.current.motion).toEqual({ id: "wave_hello", repeat: false });
    wait(1);
    expect(result.current.motion).toBeNull();
  });

  it("途中で同じ感情が来たら、初めからやり直す", () => {
    const result = setup();
    act(() => result.current.express("greeting"));
    const first = result.current.motion;
    wait(2000);
    act(() => result.current.express("greeting"));
    expect(result.current.motion).not.toBe(first);
    wait(2000);
    expect(result.current.motion).not.toBeNull();
  });

  it.each([
    ["calm", "serene"],
    ["sad", "sorrow"],
    ["apology", "sorry"],
    ["troubled", "bothered"],
    ["serious", "grave"],
    ["pout", "sulk"],
  ] as const)("%s は、止めるまで笑顔に戻らない", (face, id) => {
    const result = setup();
    act(() => result.current.express(face));
    wait(60_000);
    expect(result.current.motion).toEqual({ id, repeat: true });
    act(() => result.current.stop());
    expect(result.current.motion).toBeNull();
  });

  it("「うれしい」は、1 回で話している動きに戻る", () => {
    const result = setup();
    act(() => result.current.express("joy"));
    wait(3000);
    expect(result.current.motion).toBeNull();
  });

  it("「ふつう」が来たら、途中の動きをやめる", () => {
    const result = setup();
    act(() => result.current.express("joy"));
    act(() => result.current.express("neutral"));
    expect(result.current.motion).toBeNull();
  });
});
