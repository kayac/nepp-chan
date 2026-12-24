import { render } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { useSlideUp } from "./useSlideUp";

const ROW = 40;
const animate = vi.fn();

const List = ({ rows }: { rows: string[] }) => {
  const list = useRef<HTMLUListElement>(null);
  useSlideUp(list);
  return (
    <ul ref={list}>
      {rows.map((row) => (
        <li key={row} ref={(li) => void (li && Object.assign(li, { animate }))}>
          {row}
        </li>
      ))}
    </ul>
  );
};

const indexIn = (row: Element) =>
  [...(row.parentElement?.children ?? [])].indexOf(row);

beforeEach(() => {
  stubReducedMotion(false);
  animate.mockReset();
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(ROW);
  vi.spyOn(HTMLElement.prototype, "offsetTop", "get").mockImplementation(
    function (this: HTMLElement) {
      const below = (this.parentElement?.children.length ?? 0) - indexIn(this);
      return -below * ROW;
    },
  );
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("useSlideUp", () => {
  it("下に増えた行のぶんだけ、上の行を元の場所からすべらせる", () => {
    const { rerender } = render(<List rows={["a"]} />);
    expect(animate).not.toHaveBeenCalled();
    rerender(<List rows={["a", "b"]} />);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0][0]).toEqual({
      transform: `translateY(${ROW}px)`,
    });
  });

  it("「視差効果を減らす」では、すべらせない", () => {
    stubReducedMotion(true);
    const { rerender } = render(<List rows={["a"]} />);
    rerender(<List rows={["a", "b"]} />);
    expect(animate).not.toHaveBeenCalled();
  });

  it("いちばん上の行が消えても、残りは動かさない", () => {
    const { rerender } = render(<List rows={["a", "b"]} />);
    rerender(<List rows={["b"]} />);
    expect(animate).not.toHaveBeenCalled();
  });
});
