import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { Expression, Motion } from "~/lib/live2d/createRig";
import { LookGallery } from "./LookGallery";

vi.mock("~/components/live2d/Live2DCanvas", () => ({
  Live2DCanvas: ({
    motion,
    expression,
    talking,
  }: {
    motion: Motion | null;
    expression?: Expression;
    talking: boolean;
  }) => (
    <div data-testid="neppchan">
      {[motion?.id, expression?.id, talking && "話す"]
        .filter(Boolean)
        .join(" ")}
    </div>
  ),
}));

const press = (name: string) =>
  fireEvent.click(screen.getByRole("button", { name }));
const shown = () => screen.getByTestId("neppchan").textContent;

describe("LookGallery", () => {
  it("選んだ表情を見せ、選んだものが分かる", () => {
    render(<LookGallery />);
    press("ぷんぷん");
    expect(shown()).toBe("sulk");
    expect(screen.getByRole("button", { pressed: true })).toHaveTextContent(
      "ぷんぷん",
    );
  });

  it("まだ使っていない表情から動きに移ると、前の表情は残らない", () => {
    render(<LookGallery />);
    press("ウィンク");
    expect(shown()).toBe("wink");
    press("お辞儀");
    expect(shown()).toBe("bow");
  });

  it("話しながらの表情も見られる", () => {
    render(<LookGallery />);
    press("悲しい");
    fireEvent.click(screen.getByRole("checkbox", { name: "話しながら" }));
    expect(shown()).toBe("sorrow 話す");
  });
});
