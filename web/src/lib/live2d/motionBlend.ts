import {
  createFeelingOutput,
  type FeelingOutput,
  faceOf,
  feelingAt,
  findMotion,
} from "./feelings";
import { smooth } from "./rig/math";
import { RigPhysics } from "./rig/physics";

const BLEND_SECONDS = 0.4;
const PROGRESS_KEYS = ["tearFall", "sighRise"] as const;

export const mixMotion = (
  from: FeelingOutput,
  to: FeelingOutput,
  progress: number,
) => {
  const weight = smooth(progress);
  const mixed = { ...to };
  for (const key of Object.keys(to) as (keyof FeelingOutput)[]) {
    mixed[key] = from[key] + (to[key] - from[key]) * weight;
  }
  for (const key of PROGRESS_KEYS)
    mixed[key] = weight < 1 ? to[key] || from[key] : to[key];
  return mixed;
};

export class BlendedPhysics extends RigPhysics {
  private last = createFeelingOutput();
  private from: FeelingOutput | null = null;
  private sinceChange = 0;

  startMotion() {
    this.from = this.last;
    this.sinceChange = 0;
    this.motionTime = 0;
  }

  override step(dt: number, state: Parameters<RigPhysics["step"]>[1]) {
    this.sinceChange += dt;
    const pose = super.step(dt, state);
    const duration = findMotion(state.activeMotion)?.duration;
    this.motionFinished = Boolean(duration && this.motionTime >= duration);
    return {
      ...pose,
      extra: {
        ...pose.extra,
        ...faceOf(this.last),
        irisScale: pose.extra.irisScale * (1 + this.last.irisGrow),
        browVisible: state.extra.browVisible,
      },
    };
  }

  override evaluateMotion(motionId: string | null, time: number) {
    const target = feelingAt(motionId, time);
    this.last = this.from
      ? mixMotion(this.from, target, this.sinceChange / BLEND_SECONDS)
      : target;
    if (this.sinceChange >= BLEND_SECONDS) this.from = null;
    return this.last;
  }
}
