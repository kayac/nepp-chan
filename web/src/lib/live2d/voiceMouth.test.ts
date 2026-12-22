import { describe, expect, it } from "vitest";
import { mouthFromVoice, type VoiceFrame, VoiceLipSync } from "./voiceMouth";

const MAX_HZ = 8000;
const BINS = 800;

/** low / mid / high は、口の形を見分ける 3 つの帯域の強さ */
const frame = (
  [low, mid, high]: [number, number, number],
  { openness = 0.6, minHz = 0 } = {},
): VoiceFrame => ({
  openness,
  minHz,
  maxHz: MAX_HZ,
  spectrum: Uint8Array.from({ length: BINS }, (_, i) => {
    const hz = minHz + (i * (MAX_HZ - minHz)) / BINS;
    if (hz < 560) return low;
    return hz < 1250 ? mid : high;
  }),
});

describe("mouthFromVoice", () => {
  it.each([
    ["a", [100, 120, 50], 0.6],
    ["i", [120, 40, 120], 0.6],
    ["u", [200, 60, 40], 0.3],
    ["e", [80, 120, 110], 0.6],
    ["o", [130, 110, 40], 0.6],
  ] as const)("音の成分から「%s」の口を選ぶ", (vowel, bands, openness) => {
    expect(mouthFromVoice(frame([...bands], { openness })).vowel).toBe(vowel);
  });

  it("大げさに開けても、「う」は「う」の口のまま", () => {
    const quiet = frame([200, 60, 40], { openness: 0.3 });
    const mouth = mouthFromVoice({
      ...quiet,
      openness: 0.9,
      plainOpenness: 0.3,
    });
    expect(mouth).toMatchObject({ vowel: "u", open: 0.9 });
  });

  it("周波数の始まりが違う声の元でも、同じ成分なら同じ口になる", () => {
    const bands: [number, number, number] = [120, 40, 120];
    expect(mouthFromVoice(frame(bands, { minHz: 100 })).vowel).toBe("i");
  });

  it.each([
    [0.07, 0],
    [0.08, 0.08],
    [1.4, 1],
  ])("開き %f は %f になる", (openness, open) => {
    expect(mouthFromVoice(frame([100, 120, 50], { openness })).open).toBe(open);
  });

  it("成分がまだ届いていなければ口を閉じる", () => {
    const empty = { ...frame([0, 0, 0]), spectrum: new Uint8Array() };
    expect(mouthFromVoice(empty).vowel).toBe("closed");
  });
});

describe("VoiceLipSync", () => {
  const widestMouth = (lipSync: VoiceLipSync, talking: boolean) =>
    Math.max(
      ...Array.from(
        { length: 60 },
        () => lipSync.stepTalk(1 / 60, talking).open,
      ),
    );
  const loud = () => frame([100, 120, 50], { openness: 1 });
  const silent = () => frame([0, 0, 0], { openness: 0 });

  it("声の元が無ければ、話しているあいだ決まったせりふで口が動く", () => {
    expect(widestMouth(new VoiceLipSync(), true)).toBeGreaterThan(0.3);
  });

  it("声の元があれば声に従い、黙っているあいだは口を閉じる", () => {
    const lipSync = new VoiceLipSync();
    lipSync.setVoice(silent);
    expect(widestMouth(lipSync, true)).toBe(0);
    lipSync.setVoice(loud);
    expect(widestMouth(lipSync, true)).toBeGreaterThan(0.9);
  });

  it("話していないあいだは、声の元に音があっても口を動かさない", () => {
    const lipSync = new VoiceLipSync();
    lipSync.setVoice(loud);
    expect(widestMouth(lipSync, false)).toBe(0);
  });

  it("声の元を外すと、決まったせりふに戻る", () => {
    const lipSync = new VoiceLipSync();
    lipSync.setVoice(silent);
    lipSync.setVoice(null);
    expect(widestMouth(lipSync, true)).toBeGreaterThan(0.3);
  });
});
