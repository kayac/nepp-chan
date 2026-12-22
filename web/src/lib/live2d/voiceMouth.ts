import { LipSyncController } from "./rig/lipsync";

export interface VoiceFrame {
  /** 口の開き（0〜1）。音の大きさからの換算は、声の元ごとに行う */
  openness: number;
  /** 母音を見分けるときの開き。口を大げさに開けても「う」が「あ」にならないよう、openness と分けて渡せる */
  plainOpenness?: number;
  /** minHz から maxHz までを等分した、周波数ごとの強さ（0〜255） */
  spectrum: Uint8Array;
  minHz: number;
  maxHz: number;
}

/** 口を動かす声の元。毎フレーム呼ばれる */
export type VoiceSource = () => VoiceFrame;

const CLOSED = { vowel: "closed", open: 0, accent: 0 };
const QUIET_BELOW = 0.08;

const bandAverage = (
  { spectrum, minHz, maxHz }: VoiceFrame,
  fromHz: number,
  toHz: number,
) => {
  const binHz = (maxHz - minHz) / spectrum.length;
  const band = spectrum.subarray(
    Math.max(0, Math.floor((fromHz - minHz) / binHz)),
    Math.max(0, Math.ceil((toHz - minHz) / binHz) + 1),
  );
  return band.reduce((sum, value) => sum + value, 0) / Math.max(1, band.length);
};

// 帯域としきい値は rig/lipsync.js の sampleMic() と同じ
const vowelOf = (frame: VoiceFrame) => {
  const { plainOpenness = frame.openness } = frame;
  const low = bandAverage(frame, 220, 560);
  const mid = bandAverage(frame, 560, 1250);
  const high = bandAverage(frame, 1250, 2900);
  const total = low + mid + high + 1e-4;
  const lowShare = low / total;
  const midShare = mid / total;
  const highShare = high / total;
  if (highShare > 0.34 && midShare < 0.36) return "i";
  if (highShare > 0.28 && midShare >= 0.32) return "e";
  if (lowShare > 0.5 && plainOpenness < 0.55) return "u";
  if (lowShare > 0.42 && midShare > 0.32) return "o";
  return "a";
};

export const mouthFromVoice = (frame: VoiceFrame) => {
  if (frame.openness < QUIET_BELOW || frame.spectrum.length === 0)
    return CLOSED;
  const open = Math.min(1, frame.openness);
  return { vowel: vowelOf(frame), open, accent: open };
};

export class VoiceLipSync extends LipSyncController {
  private voice: VoiceSource | null = null;
  private talkTime = 0;

  setVoice(voice: VoiceSource | null) {
    this.voice = voice;
  }

  restartTalk() {
    this.talkTime = 0;
  }

  /** 声の元があれば声に、無ければ決まったせりふに合わせて口を動かす */
  stepTalk(dt: number, talking: boolean) {
    this.micActive = talking && this.voice !== null;
    const mouth = this.step(dt, {
      isTalkMotion: talking,
      motionTime: this.talkTime,
    });
    this.talkTime += dt;
    return mouth;
  }

  override sampleMic() {
    return this.voice ? mouthFromVoice(this.voice()) : CLOSED;
  }
}
