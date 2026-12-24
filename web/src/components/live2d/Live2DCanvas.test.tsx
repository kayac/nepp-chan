import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadParts, NEPPCHAN, type Parts } from "~/lib/live2d/character";
import {
  createRig,
  type Expression,
  type Motion,
  type Rig,
} from "~/lib/live2d/createRig";
import type { Gaze } from "~/lib/live2d/gaze";
import { EXPRESSIONS } from "~/lib/live2d/rig/rig-config";
import type { VoiceSource } from "~/lib/live2d/voiceMouth";
import { Live2DCanvas } from "./Live2DCanvas";

vi.mock("~/lib/live2d/createRig", () => ({ createRig: vi.fn() }));
vi.mock("~/lib/live2d/character", async (importOriginal) => ({
  ...(await importOriginal<typeof import("~/lib/live2d/character")>()),
  loadParts: vi.fn(),
}));

const rig = {
  setMotion: vi.fn(),
  setExpression: vi.fn(),
  setTalking: vi.fn(),
  setVoice: vi.fn(),
  setGaze: vi.fn(),
  setReducedMotion: vi.fn(),
  destroy: vi.fn(),
};
const PARTS = {} as Parts;
const cameraFor = () => ({ zoom: 1, panX: 0, panY: 0 });
const BREEZE = { id: "breeze" };
const TALK = { id: "talk" };
const canvas = (
  motion: Motion,
  {
    talking = false,
    voice = null as VoiceSource | null,
    gaze = undefined as Gaze | undefined,
    expression = undefined as Expression | undefined,
  } = {},
) => (
  <Live2DCanvas
    character={NEPPCHAN}
    motion={motion}
    expression={expression}
    talking={talking}
    voice={voice}
    gaze={gaze}
    label="ねっぷちゃん"
    cameraFor={cameraFor}
    fallback={<p role="alert">表示できません</p>}
  />
);

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(createRig).mockResolvedValue(rig);
  vi.mocked(loadParts).mockResolvedValue(PARTS);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Live2DCanvas", () => {
  it("読み込みが終わると、動きを減らす設定と最初の動きを渡す", async () => {
    render(canvas(BREEZE));
    await waitFor(() => expect(rig.setMotion).toHaveBeenCalledWith(BREEZE));
    expect(rig.setReducedMotion).toHaveBeenCalledWith(true);
  });

  it("動きが変わっても絵を読み込み直さない", async () => {
    const { rerender } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setMotion).toHaveBeenCalled());
    rerender(canvas(TALK));
    expect(rig.setMotion).toHaveBeenLastCalledWith(TALK);
    expect(loadParts).toHaveBeenCalledTimes(1);
  });

  it("同じ動きでも、新しく渡せばもう一度させる", async () => {
    const { rerender } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setMotion).toHaveBeenCalledTimes(1));
    rerender(canvas({ ...BREEZE }));
    expect(rig.setMotion).toHaveBeenCalledTimes(2);
  });

  it("話しているかどうかと声の元は、動きと別に渡す", async () => {
    const { rerender } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setTalking).toHaveBeenCalledWith(false));
    const voice = vi.fn();
    rerender(canvas(BREEZE, { talking: true, voice }));
    expect(rig.setTalking).toHaveBeenLastCalledWith(true);
    expect(rig.setVoice).toHaveBeenLastCalledWith(voice);
    expect(rig.setMotion).toHaveBeenCalledTimes(1);
  });

  it("視線は、動きと別に渡す", async () => {
    const { rerender } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setGaze).toHaveBeenCalledWith(undefined));
    rerender(canvas(BREEZE, { gaze: "thinking" }));
    expect(rig.setGaze).toHaveBeenLastCalledWith("thinking");
    expect(rig.setMotion).toHaveBeenCalledTimes(1);
  });

  it("表情は、動きと別に渡し、外せばふつうの顔に戻す", async () => {
    const { rerender } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setMotion).toHaveBeenCalled());
    const expression = EXPRESSIONS[1];
    rerender(canvas(BREEZE, { expression }));
    expect(rig.setExpression).toHaveBeenLastCalledWith(expression);
    rerender(canvas(BREEZE));
    expect(rig.setExpression).toHaveBeenLastCalledWith(undefined);
    expect(rig.setMotion).toHaveBeenCalledTimes(1);
  });

  it("読み込みに失敗すると fallback を出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(loadParts).mockRejectedValue(new Error("not found"));
    render(canvas(BREEZE));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "表示できません",
    );
  });

  it("描画を始められないと fallback を出す", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(createRig).mockRejectedValue(
      new Error("WebGL2 is not supported"),
    );
    render(canvas(BREEZE));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "表示できません",
    );
  });

  it("画面を離れると描画を止める", async () => {
    const { unmount } = render(canvas(BREEZE));
    await waitFor(() => expect(rig.setMotion).toHaveBeenCalled());
    unmount();
    expect(rig.destroy).toHaveBeenCalledTimes(1);
  });

  it("描画の準備中に画面を離れたら、できた描画をすぐ片付ける", async () => {
    let finish = (_: Rig) => {};
    vi.mocked(createRig).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = render(canvas(BREEZE));
    await waitFor(() => expect(createRig).toHaveBeenCalled());
    unmount();
    finish(rig);
    await waitFor(() => expect(rig.destroy).toHaveBeenCalledTimes(1));
    expect(rig.setMotion).not.toHaveBeenCalled();
  });

  it("読み込み中に画面を離れたら描画を始めない", async () => {
    let finish = (_: Parts) => {};
    vi.mocked(loadParts).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      }),
    );
    const { unmount } = render(canvas(BREEZE));
    unmount();
    finish(PARTS);
    await vi.dynamicImportSettled();
    expect(createRig).not.toHaveBeenCalled();
  });
});
