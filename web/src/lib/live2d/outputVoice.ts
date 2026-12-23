import { clamp01 } from "./rig/math";
import type { VoiceSource } from "./voiceMouth";

export interface VoiceOutput {
  getOutputByteFrequencyData: () => Uint8Array;
}

export const OUTPUT_MIN_HZ = 100;
export const OUTPUT_MAX_HZ = 8000;

const MIN_DECIBELS = -100;
const MAX_DECIBELS = -30;

interface Scale {
  floor: number;
  gain: number;
}

const MOUTH: Scale = { floor: 0.0085, gain: 60 };
const VOWEL: Scale = { floor: 0.004, gain: 14 };

const POWERS = Float64Array.from({ length: 256 }, (_, byte) => {
  const decibels = MIN_DECIBELS + (byte / 255) * (MAX_DECIBELS - MIN_DECIBELS);
  return byte === 0 ? 0 : 10 ** (decibels / 10);
});

const strengthOf = (spectrum: Uint8Array) =>
  Math.sqrt(spectrum.reduce((sum, byte) => sum + POWERS[byte], 0));

const opennessOf = (strength: number, { floor, gain }: Scale) =>
  clamp01((strength - floor) * gain);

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
