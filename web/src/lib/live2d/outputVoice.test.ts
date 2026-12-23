import { describe, expect, it } from "vitest";
import { voiceFromOutput } from "./outputVoice";
import { mouthFromVoice } from "./voiceMouth";

const spectrum = (value: number, loudBins = 1024) =>
  new Uint8Array(1024).fill(value, 0, loudBins);
const heard = (bytes: Uint8Array) =>
  voiceFromOutput({ getOutputByteFrequencyData: () => bytes })();

describe("voiceFromOutput", () => {
  it.each([
    ["無音", 0, spectrum(0)],
    ["音が止まったあとの残り", 0, spectrum(60)],
    ["つながる前の空の成分", 0, new Uint8Array()],
    ["振り切れた音", 1, spectrum(255)],
  ])("%sでは、開きが %d になる", (_, openness, bytes) => {
    expect(heard(bytes).openness).toBe(openness);
  });

  it("大きい音ほど開く", () => {
    const quiet = heard(spectrum(190, 20)).openness;
    const loud = heard(spectrum(195, 20)).openness;
    expect(quiet).toBeGreaterThan(0.5);
    expect(loud).toBeGreaterThan(quiet);
    expect(loud).toBeLessThan(1);
  });

  it("弱い音では口が閉じる", () => {
    expect(mouthFromVoice(heard(spectrum(168, 20))).open).toBe(0);
  });

  it("口が開ききる強さの「う」でも、「う」の口のまま", () => {
    const mouth = mouthFromVoice(heard(spectrum(195, 60)));
    expect(mouth).toMatchObject({ vowel: "u", open: 1 });
  });

  it("呼ぶたびに、その時の音を読む", () => {
    let current = spectrum(0);
    const voice = voiceFromOutput({
      getOutputByteFrequencyData: () => current,
    });
    expect(voice().openness).toBe(0);
    current = spectrum(255);
    expect(voice().openness).toBe(1);
  });
});
