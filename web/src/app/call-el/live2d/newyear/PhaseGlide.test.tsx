import { render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PhaseGlide } from "./PhaseGlide";

const PLACES: Record<string, { x: number; y: number; width: number }> = {
  call: { x: 10, y: 200, width: 400 },
  ending: { x: 110, y: 150, width: 200 },
};
const MIDWAY = 30;

let gliding: boolean;
const animate = vi.fn((_frames: Keyframe[]) => {
  gliding = true;
  return {
    cancel: () => {
      gliding = false;
    },
  };
});
const page = createRef<HTMLElement>();

const Page = ({
  phase,
  reducedMotion = false,
}: {
  phase: string;
  reducedMotion?: boolean;
}) => (
  <main ref={page}>
    <PhaseGlide phase={phase} page={page} reducedMotion={reducedMotion}>
      {phase}
    </PhaseGlide>
  </main>
);

const scrollDown = (top: number) => {
  if (page.current) page.current.scrollTop = top;
};
const starts = () => animate.mock.calls.map(([[start]]) => start.transform);

beforeEach(() => {
  gliding = false;
  animate.mockClear();
  Object.assign(HTMLElement.prototype, { animate });
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
    function (this: HTMLElement) {
      const { x, y, width } = PLACES[this.textContent ?? ""];
      const scrolled = page.current?.scrollTop ?? 0;
      return new DOMRect(
        x + (gliding ? MIDWAY : 0),
        y - scrolled,
        width,
        width,
      );
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
});

describe("PhaseGlide", () => {
  it("画面が替わると、前の場所と大きさから動く", () => {
    const { rerender } = render(<Page phase="call" />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<Page phase="ending" />);
    expect(starts()).toEqual(["translate(-100px, 50px) scale(2)"]);
  });

  it("同じ画面のまま描き直しても、動かさない", () => {
    const { rerender } = render(<Page phase="call" />);
    rerender(<Page phase="call" />);
    expect(animate).not.toHaveBeenCalled();
  });

  it("スクロールしていたら、見えていた場所から動き、ページは先頭に戻る", () => {
    const { rerender } = render(<Page phase="call" />);
    scrollDown(80);
    rerender(<Page phase="ending" />);
    expect(starts()).toEqual(["translate(-100px, -30px) scale(2)"]);
    expect(page.current?.scrollTop).toBe(0);
  });

  it("動いている途中でまた替わると、いまの場所から動き直す", () => {
    const { rerender } = render(<Page phase="call" />);
    rerender(<Page phase="ending" />);
    rerender(<Page phase="call" />);
    expect(starts()[1]).toBe("translate(130px, -50px) scale(0.5)");
  });

  it("「視差効果を減らす」では、動かさずに先頭へ戻す", () => {
    const { rerender } = render(<Page phase="call" reducedMotion />);
    scrollDown(80);
    rerender(<Page phase="ending" reducedMotion />);
    expect(animate).not.toHaveBeenCalled();
    expect(page.current?.scrollTop).toBe(0);
  });
});
