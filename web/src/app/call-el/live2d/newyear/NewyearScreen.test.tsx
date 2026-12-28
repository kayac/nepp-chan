import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Live2DCanvas } from "~/components/live2d/Live2DCanvas";
import { stubReducedMotion } from "~/test/stubReducedMotion";
import { stubResizeObserver } from "~/test/stubResizeObserver";
import { Conversation } from "../Conversation";
import { useCall } from "../useCall";

vi.mock("~/components/live2d/Live2DCanvas", () => ({
  Live2DCanvas: vi.fn(),
}));

const line = {
  dial: vi.fn(),
  hangUp: vi.fn(),
  output: { getOutputByteFrequencyData: () => new Uint8Array() },
};
let events: ReturnType<typeof useCall>["events"];

const NewyearCall = () => {
  const call = useCall(async () => null);
  events = call.events;
  return <Conversation call={call} line={line} />;
};

const press = (name: string) =>
  userEvent.click(screen.getByRole("button", { name }));
const shown = () => vi.mocked(Live2DCanvas).mock.lastCall?.[0];

beforeEach(() => {
  vi.resetAllMocks();
  stubReducedMotion(false);
  stubResizeObserver();
  vi.mocked(Live2DCanvas).mockReturnValue(<div />);
  window.history.replaceState(null, "", "/talk?theme=newyear");
  render(<NewyearCall />);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("年賀版の通話前", () => {
  it("賀詞と行き先を出し、手を上げて待つ", () => {
    expect(
      screen.getByRole("heading", {
        name: "2027 あけましておめでとうございます",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "まちのAI" })).toHaveAttribute(
      "href",
      "https://machi-no.ai/",
    );
    expect(
      screen.getByRole("link", { name: "プライバシーポリシー" }),
    ).toHaveAttribute("href", "https://nepp-chan.ai/privacy/");
    expect(shown()?.motion).toEqual({ id: "newyear_wave" });
    expect(line.dial).not.toHaveBeenCalled();
  });
});

describe("年賀版の通話中", () => {
  it("発信すると年賀状が消え、通話の状態と「切る」が出る", async () => {
    await press("今ここで話す");
    expect(line.dial).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("呼び出しています…");
    expect(screen.queryByText("プライバシーポリシー")).not.toBeInTheDocument();
    act(() => events.onConnect());
    expect(screen.getByRole("status")).toHaveTextContent("聞いています");
    expect(screen.getByRole("button", { name: "切る" })).toBeInTheDocument();
  });

  it("丸窓の動き始めは、年賀状が残っているうちに測る", async () => {
    const cardWhenMeasured: boolean[] = [];
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(
      () => {
        cardWhenMeasured.push(
          screen.queryByText("プライバシーポリシー") !== null,
        );
        return new DOMRect();
      },
    );
    await press("今ここで話す");
    expect(cardWhenMeasured).toEqual([true, false]);
  });
});

describe("年賀版の通話終了", () => {
  beforeEach(async () => {
    await press("今ここで話す");
    act(() => events.onConnect());
    act(() => events.onMessage({ role: "user", message: "ひみつの話" }));
    await press("切る");
  });

  it("案内へ焦点を移し、相談先のリンクに会話を含めない", () => {
    const ending = screen.getByRole("region", { name: "まちのAI" });
    expect(ending).toHaveFocus();
    expect(within(ending).getByRole("link")).toHaveAttribute(
      "href",
      "https://machi-no.ai/#contact",
    );
    expect(screen.queryByText(/ひみつの話/)).not.toBeInTheDocument();
  });

  it("「もう一度話す」は年賀状に戻るだけで、かけ直さない", async () => {
    await press("もう一度話す");
    expect(screen.getByRole("button", { name: "今ここで話す" })).toHaveFocus();
    expect(line.dial).toHaveBeenCalledTimes(1);
  });
});

it("つながる前に失敗しても理由を出し、年賀状に戻ると消える", async () => {
  await press("今ここで話す");
  act(() => events.onError("マイクを使えません"));
  expect(screen.getByRole("alert")).toHaveTextContent("マイクを使えません");
  await press("もう一度話す");
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});
