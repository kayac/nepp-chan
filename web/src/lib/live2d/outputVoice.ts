import type { VoiceSource } from "./voiceMouth";

/** ElevenLabs の SDK が返す、ねっぷちゃんの声の成分（0〜255） */
export interface VoiceOutput {
  getOutputByteFrequencyData: () => Uint8Array;
}

// SDK は成分をこの範囲に絞って返す
export const OUTPUT_MIN_HZ = 100;
export const OUTPUT_MAX_HZ = 8000;

// AnalyserNode の 0〜255 が表す、既定の範囲
const MIN_DECIBELS = -100;
const MAX_DECIBELS = -30;

interface Scale {
  floor: number;
  gain: number;
}

// 約 -40dB より弱いと閉じる。読み上げの声を SDK と同じ計算に通して決めた値で、本物の声の強さは測っていない
const MOUTH: Scale = { floor: 0.0085, gain: 60 };
// 母音の見分けのしきい値（voiceMouth.ts）に合う、控えめな換算
const VOWEL: Scale = { floor: 0.004, gain: 14 };

const POWERS = Float64Array.from({ length: 256 }, (_, byte) => {
  const decibels = MIN_DECIBELS + (byte / 255) * (MAX_DECIBELS - MIN_DECIBELS);
  return byte === 0 ? 0 : 10 ** (decibels / 10);
});

// SDK の getOutputVolume は対数の値の平均で、音が止まっても下がるのが遅く、口が閉じない
const strengthOf = (spectrum: Uint8Array) =>
  Math.sqrt(spectrum.reduce((sum, byte) => sum + POWERS[byte], 0));

const opennessOf = (strength: number, { floor, gain }: Scale) =>
  Math.min(1, Math.max(0, (strength - floor) * gain));

export const voiceFromOutput =
  ({ getOutputByteFrequencyData }: VoiceOutput): VoiceSource =>
  () => {
    const spectrum = getOutputByteFrequencyData();
    const strength = strengthOf(spectrum);
    return {
      openness: opennessOf(strength, MOUTH),
      plainOpenness: opennessOf(strength, VOWEL),
      spectrum,
      minHz: OUTPUT_MIN_HZ,
      maxHz: OUTPUT_MAX_HZ,
    };
  };
