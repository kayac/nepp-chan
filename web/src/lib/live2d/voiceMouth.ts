import { LipSyncController, vowelFromBands } from "./rig/lipsync";

export interface VoiceFrame {
  openness: number;
  plainOpenness?: number;
  spectrum: Uint8Array;
  minHz: number;
  maxHz: number;
}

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

const vowelOf = (frame: VoiceFrame) =>
  vowelFromBands(
    bandAverage(frame, 220, 560),
    bandAverage(frame, 560, 1250),
    bandAverage(frame, 1250, 2900),
    frame.plainOpenness ?? frame.openness,
  );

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
