import {
  OUTPUT_MAX_HZ,
  OUTPUT_MIN_HZ,
  type VoiceOutput,
} from "~/lib/live2d/outputVoice";
import { textToPhonemes } from "~/lib/live2d/rig/lipsync";

const BINS = 1024;
const PITCH_HZ = 250;
const FADE_SECONDS = 0.02;
const HARMONICS = 12;

// 口の形は低・中・高の 3 つの帯域で見分けるので、帯域ごとに鳴らす。数は声の高さの何倍か
const BANDS = [
  [1, 2],
  [3, 4, 5],
  [6, 7, 8, 9, 10, 11],
];
/** 母音ごとの、低・中・高の大きさ */
const VOWEL_LEVELS: Record<string, readonly number[]> = {
  a: [0.02, 0.1, 0.01],
  i: [0.06, 0.0003, 0.04],
  u: [0.08, 0.002, 0.0005],
  e: [0.015, 0.07, 0.05],
  o: [0.06, 0.06, 0.0005],
};
const SILENT = [0, 0, 0];
// 下げないと、どの音でも口が開ききり、本物のような差が出ない
const LOUDNESS = 0.5;

/** SDK と同じく、声の範囲だけを決まった本数に詰め直す */
export const voiceRange = (spectrum: Uint8Array, sampleRate: number) => {
  const binHz = sampleRate / 2 / spectrum.length;
  return Uint8Array.from({ length: BINS }, (_, i) => {
    const hz =
      OUTPUT_MIN_HZ + (i / (BINS - 1)) * (OUTPUT_MAX_HZ - OUTPUT_MIN_HZ);
    const position = Math.min(spectrum.length - 1, hz / binHz);
    const low = Math.floor(position);
    const high = Math.min(spectrum.length - 1, low + 1);
    return spectrum[low] + (spectrum[high] - spectrum[low]) * (position - low);
  });
};

export interface ReplayVoice extends VoiceOutput {
  speak: (text: string) => void;
  hush: () => void;
  close: () => void;
}

/** かなの母音をなぞるだけの合成の声。外部を呼ばず、口パクへは本物の SDK と同じ形で渡す */
export const openReplayVoice = (): ReplayVoice => {
  const context = new AudioContext();
  const analyser = context.createAnalyser();
  analyser.connect(context.destination);
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  let speaking: OscillatorNode[] = [];

  const hush = () => {
    for (const source of speaking) source.stop();
    speaking = [];
  };

  const speakBand = (text: string, band: number) => {
    const harmonics = new Float32Array(HARMONICS);
    for (const multiple of BANDS[band]) harmonics[multiple] = 1;
    const source = new OscillatorNode(context, {
      frequency: PITCH_HZ,
      periodicWave: new PeriodicWave(context, {
        imag: harmonics,
        disableNormalization: true,
      }),
    });
    const gain = new GainNode(context, { gain: 0 });
    source.connect(gain).connect(analyser);

    let at = context.currentTime;
    for (const { vowel, duration } of textToPhonemes(text)) {
      const level = (VOWEL_LEVELS[vowel] ?? SILENT)[band];
      gain.gain.setTargetAtTime(level * LOUDNESS, at, FADE_SECONDS);
      at += duration;
    }
    source.start();
    source.stop(at);
    return source;
  };

  const speak = (text: string) => {
    hush();
    speaking = BANDS.map((_, band) => speakBand(text, band));
  };

  return {
    speak,
    hush,
    getOutputByteFrequencyData: () => {
      analyser.getByteFrequencyData(spectrum);
      return voiceRange(spectrum, context.sampleRate);
    },
    close: () => {
      hush();
      void context.close();
    },
  };
};
