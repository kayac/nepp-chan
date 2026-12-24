import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CallLive2DPage } from "./CallLive2DPage";

vi.mock("./replay/ReplayCall", () => ({ ReplayCall: () => "作り物の会話" }));
vi.mock("./looks/LookGallery", () => ({ LookGallery: () => "表情の一覧" }));
vi.mock("./LiveCall", () => ({ LiveCall: () => "本物の会話" }));

afterEach(() => window.history.replaceState(null, "", "/"));

describe("CallLive2DPage", () => {
  it.each([
    ["", "本物の会話"],
    ["?call=live", "本物の会話"],
    ["?call=replay", "作り物の会話"],
    ["?call=looks", "表情の一覧"],
  ])("/call-live2d%s は%sを開く", async (search, text) => {
    window.history.replaceState(null, "", `/call-live2d${search}`);
    render(<CallLive2DPage />);
    expect(await screen.findByText(text)).toBeVisible();
  });
});
