import { describe, expect, it } from "vitest";
import { voiceRange } from "./replayVoice";

describe("voiceRange", () => {
  const SAMPLE_RATE = 48_000;
  const tone = (hz: number) => {
    const spectrum = new Uint8Array(1024);
    spectrum[Math.round(hz / (SAMPLE_RATE / 2 / 1024))] = 200;
    return spectrum;
  };

  it.each([100, 1000, 7900])(
    "%i Hz の音が、100〜8000 Hz を等分した位置に来る",
    (hz) => {
      const range = voiceRange(tone(hz), SAMPLE_RATE);
      expect(range).toHaveLength(1024);
      const loudest = range.indexOf(Math.max(...range));
      const peakHz = 100 + (loudest / 1023) * 7900;
      expect(Math.abs(peakHz - hz)).toBeLessThan(25);
    },
  );

  it("範囲の外の音は入らない", () => {
    expect(Math.max(...voiceRange(tone(12_000), SAMPLE_RATE))).toBe(0);
  });
});
