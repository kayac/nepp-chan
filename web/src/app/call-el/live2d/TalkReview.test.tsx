import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TalkReview } from "./TalkReview";

describe("TalkReview", () => {
  it("だれのことばかと、言った時刻と、札を並べる", () => {
    const clock = Date.parse("2026-12-20T16:05:00+09:00");
    render(
      <TalkReview
        onClose={vi.fn()}
        lines={[
          { id: 1, from: "caller", at: 0, clock, text: "やったよ" },
          {
            id: 2,
            from: "reply",
            at: 60_000,
            clock: clock + 60_000,
            spoken: true,
            text: "すごい！",
            reply: { id: 1, face: "joy", shownAt: 1, cut: true },
          },
        ]}
      />,
    );
    expect(
      screen.getAllByRole("listitem").map((row) => row.textContent),
    ).toEqual([
      "あなたやったよ16:05",
      "ねっぷちゃんすごい！途中までうれしい16:06",
    ]);
  });
});
