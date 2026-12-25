import { clamp, clamp01, smooth } from "./math.js";
import { createMotionOutput, MOTION_BY_ID } from "./motions.js";

export function motionMouthOverlay(open) {
  return open < 0.1 ? 0 : Math.max(open, 0.22);
}

export function closeEyeOverlay(base, close) {
  const open = base * (1 - close);
  if (close <= 0 || open >= 0.4) return open;
  return 0.4 * smooth((open - 0.25) / 0.15);
}

export const ARM_B_SHOW_AT = 0.58;
export const ARM_B_HIDE_BELOW = 0.5;
const ARM_FADE_SEC = 0;

function approach(value, target, sec, dt) {
  if (sec <= 0) return target;
  const stepSize = dt / sec;
  return value < target
    ? Math.min(target, value + stepSize)
    : Math.max(target, value - stepSize);
}

export function armBAngles(lift) {
  const u = clamp01((lift - ARM_B_HIDE_BELOW) / (1 - ARM_B_HIDE_BELOW));
  return { shoulder: -0.35 + u * 0.9, elbow: 0.1 + u * 0.35, wrist: u * 0.1 };
}

class ArmSwitch {
  constructor() {
    this.showB = false;
    this.alphaA = 1;
    this.alphaB = 0;
  }

  step(lift, dt) {
    if (!this.showB && lift >= ARM_B_SHOW_AT) this.showB = true;
    else if (this.showB && lift < ARM_B_HIDE_BELOW) this.showB = false;
    this.alphaA = approach(this.alphaA, this.showB ? 0 : 1, ARM_FADE_SEC, dt);
    if (this.showB) this.alphaB = 1;
    else if (this.alphaA >= 1) this.alphaB = 0;
    return { alphaA: this.alphaA, alphaB: this.alphaB };
  }
}

const HAIR_TURN_INERTIA = 0.45;

class Spring1D {
  constructor(stiffness = 120, damping = 12) {
    this.x = 0;
    this.v = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  step(target, impulse, dt) {
    const force =
      (target - this.x) * this.stiffness - this.v * this.damping + impulse;
    this.v += force * dt;
    this.x += this.v * dt;
    if (this.x > 4) this.x = 4;
    if (this.x < -4) this.x = -4;
    return this.x;
  }

  reset() {
    this.x = 0;
    this.v = 0;
  }
}

const STILL = { headX: 0, headY: 0, headZ: 0, bodyX: 0, hopY: 0 };

const lipOf = ({ lipSync, params: { mouthOpen } }) =>
  lipSync || {
    open: mouthOpen,
    energy: 0,
    weights: { a: mouthOpen > 0.04 ? 1 : 0, i: 0, u: 0, e: 0, o: 0 },
    isSpeaking: false,
  };

const aimOf = ({ params, mouse, mouseTrack }, motion, speechSway) => {
  const { x, y } = mouseTrack ? mouse : { x: 0, y: 0 };
  return {
    headX: clamp(params.headX + x * 16 + motion.headX, -35, 35),
    headY: clamp(params.headY + y * 12 + motion.headY + speechSway.y, -35, 35),
    headZ: clamp(params.headZ - x * 5 + motion.headZ + speechSway.z, -35, 35),
    bodyX: clamp(params.bodyX + motion.bodyX + x * 0.1, -1.2, 1.2),
    bodyZ: clamp(params.bodyZ + motion.bodyZ + x * 0.14, -1.2, 1.2),
    gazeX: clamp(params.gazeX + x * 0.72 + motion.gazeX, -1, 1),
    gazeY: clamp(params.gazeY + y * 0.58 + motion.gazeY, -1, 1),
  };
};

const mouthOpenOf = (params, motion, lip) => {
  if (lip.isSpeaking) return clamp(lip.open, 0, 1);
  const motionMouth = motionMouthOverlay(motion.mouthOpen);
  return clamp(Math.max(params.mouthOpen, motionMouth, lip.open), 0, 1);
};

const eyeOpenOf = (open, close) => clamp(closeEyeOverlay(open, close), 0, 1.25);

const extraOf = (extra, motion) => ({
  ...extra,
  smileEye: Math.max(extra.smileEye, motion.smileEye),
  browVisible: Math.max(extra.browVisible, motion.browVisible),
  poutMouth: Math.max(extra.poutMouth, motion.poutMouth),
});

const movesArms = ({ armRaiseAdd, armRaiseLAdd, armRaiseRAdd }) =>
  armRaiseAdd !== 0 || armRaiseLAdd !== 0 || armRaiseRAdd !== 0;

const clampArmRaise = (lift) => clamp(lift, -0.2, 1.2);

export class RigPhysics {
  constructor() {
    this.time = 0;
    this.motionTime = 0;
    this.motionFinished = false;

    this.blinkTimer = 2.4;
    this.blinkPhase = -1;
    this.blinkDuration = 0.16;

    this.springs = {
      hairFront: new Spring1D(135, 11),
      hairSideL: new Spring1D(105, 9.5),
      hairSideR: new Spring1D(95, 8.8),
      hairBack: new Spring1D(90, 9.0),
      ear: new Spring1D(170, 11.5),
      beret: new Spring1D(140, 12.5),
      beretBounce: new Spring1D(160, 13.0),
      scarfTail: new Spring1D(82, 7.8),
      tail: new Spring1D(64, 6.2),
      tailWave: new Spring1D(52, 5.4),
      armL: new Spring1D(115, 11),
      armR: new Spring1D(110, 10.5),
    };
    this.hairTips = {
      hairFront: new Spring1D(62, 6.4),
      hairSideL: new Spring1D(48, 5.2),
      hairSideR: new Spring1D(44, 4.9),
      hairBack: new Spring1D(42, 5.0),
    };
    this.reset();
  }

  reset() {
    this.motionTime = 0;
    this.armSwitchL = new ArmSwitch();
    this.armSwitchR = new ArmSwitch();
    this.previousPose = STILL;
    for (const s of Object.values(this.springs)) {
      s.reset();
    }
    for (const s of Object.values(this.hairTips)) {
      s.reset();
    }
  }

  evaluateMotion(motionId, t) {
    const out = createMotionOutput();
    const def = motionId ? MOTION_BY_ID.get(motionId) : null;
    if (def) def.evaluate(Math.min(t, def.duration ?? t), out);
    return out;
  }

  step(dt, state) {
    const { params, activeMotion } = state;
    const safeDt = clamp(dt, 0.001, 0.04);
    this.time += safeDt;
    if (activeMotion) this.motionTime += safeDt;

    const motion = this.evaluateMotion(activeMotion, this.motionTime);
    const duration = MOTION_BY_ID.get(activeMotion)?.duration;
    this.motionFinished = Boolean(duration && this.motionTime >= duration);

    const lip = lipOf(state);
    const speakPulse =
      lip.isSpeaking && activeMotion !== "talk" ? lip.energy : 0;
    const aim = aimOf(state, motion, {
      y: speakPulse * Math.sin(this.time * 8.5) * 3.2,
      z: speakPulse * Math.sin(this.time * 3.7) * 3.0,
    });
    const wind = clamp(params.wind + motion.windAdd, -1.4, 1.4);
    const blinkOpen = this.stepBlink(safeDt, state);

    const speechArm = movesArms(motion) ? 0 : speakPulse * 0.1;
    const armLift = state.extra.armRaise + motion.armRaiseAdd + speechArm;
    const armRaiseL = clampArmRaise(armLift + motion.armRaiseLAdd);
    const armRaiseR = clampArmRaise(armLift + motion.armRaiseRAdd);

    return {
      time: this.time,
      ...aim,
      brow: clamp(params.brow + motion.browAdd, -1, 1),
      mouthOpen: mouthOpenOf(params, motion, lip),
      cheek: clamp(params.cheek + motion.cheekAdd, 0, 1),
      eyeLeftOpen: eyeOpenOf(params.eyeLeftOpen * blinkOpen, motion.eyeCloseL),
      eyeRightOpen: eyeOpenOf(
        params.eyeRightOpen * blinkOpen,
        motion.eyeCloseR,
      ),
      breathAmt: this.breathAt(state),
      wind,
      hopY: motion.hopY,
      squash: motion.squash,
      armRaise: clampArmRaise(armLift),
      armRaiseL,
      armRaiseR,
      armWaveL: motion.armWaveL,
      armWaveR: motion.armWaveR,
      armSwitchL: this.armSwitchL.step(armRaiseL, safeDt),
      armSwitchR: this.armSwitchR.step(armRaiseR, safeDt),
      elbowL: motion.elbowL,
      elbowR: motion.elbowR,
      wristL: motion.wristL,
      wristR: motion.wristR,
      extra: extraOf(state.extra, motion),
      lipSync: lip,
      physics: this.stepSprings(safeDt, params, motion, aim, wind),
    };
  }

  breathAt({ params, extra }) {
    const speed = extra.sleepZzz > 0.5 ? 1.35 : 2.15;
    return params.breath * (0.5 - 0.5 * Math.cos(this.time * speed));
  }

  stepBlink(dt, { autoBlink, extra }) {
    if (!autoBlink || extra.sleepZzz >= 0.5) return 1;
    if (this.blinkPhase < 0) {
      this.blinkTimer -= dt;
      if (this.blinkTimer <= 0) {
        this.blinkPhase = 0;
        this.blinkTimer = 2.6 + Math.random() * 3.4;
      }
      return 1;
    }
    this.blinkPhase += dt / this.blinkDuration;
    if (this.blinkPhase >= 1) {
      this.blinkPhase = -1;
      return 1;
    }
    return 1 - Math.sin(this.blinkPhase * Math.PI) ** 0.75;
  }

  stepVelocity(dt, { headX, headY, headZ, bodyX }, hopY) {
    const before = this.previousPose;
    this.previousPose = { headX, headY, headZ, bodyX, hopY };
    return {
      headX: (headX - before.headX) / dt,
      headY: (headY - before.headY) / dt,
      headZ: (headZ - before.headZ) / dt,
      bodyX: (bodyX - before.bodyX) / dt,
      hopY: (hopY - before.hopY) / dt,
    };
  }

  stepSprings(dt, params, motion, aim, wind) {
    const { physicsStrength: strength, hairTailSway: sway } = params;
    const { time, springs } = this;
    const velocity = this.stepVelocity(dt, aim, motion.hopY);
    const tilt = (aim.headZ * Math.PI) / 180;
    const flutter =
      wind *
      (0.85 + 0.25 * Math.sin(time * 5.3) + 0.15 * Math.sin(time * 8.9 + 1.2));
    const tailWag =
      (Math.sin(time * 2.15) * 0.24 + Math.sin(time * 4.3 + 0.7) * 0.06) *
      sway *
      (0.35 + 0.65 * Math.min(1, strength + 0.25));

    const sideways =
      (-velocity.headX * 0.032 -
        velocity.headZ * 0.045 -
        velocity.bodyX * 2.1) *
      strength;
    const vertical =
      (-velocity.headY * 0.032 - velocity.hopY * 0.015) * strength;
    const hairPush = sideways - velocity.headX * HAIR_TURN_INERTIA * strength;

    const swing = (name, target, push) => springs[name].step(target, push, dt);
    const hair = (name, { tilted, blown, pushed }) =>
      swing(
        name,
        (-tilt * tilted + flutter * blown) * sway,
        hairPush * pushed * sway,
      ) * strength;
    const tip = (name) =>
      (this.hairTips[name].step(springs[name].x, 0, dt) - springs[name].x) *
      strength;

    return {
      hairFront: hair("hairFront", { tilted: 0.55, blown: 0.58, pushed: 0.7 }),
      hairSideL: hair("hairSideL", { tilted: 0.75, blown: 0.78, pushed: 0.95 }),
      hairSideR: hair("hairSideR", { tilted: 0.85, blown: 0.92, pushed: 1.1 }),
      hairBack: hair("hairBack", { tilted: 0.6, blown: 0.65, pushed: 0.8 }),
      ear:
        swing(
          "ear",
          flutter * 0.28 + Math.sin(time * 1.7) * 0.03,
          sideways * 0.5 + vertical * 0.45,
        ) * strength,
      beret:
        swing("beret", flutter * 0.22 - tilt * 0.14, sideways * 0.45) *
        strength,
      beretBounce: swing("beretBounce", 0, vertical * 0.85) * strength,
      scarfTail:
        swing(
          "scarfTail",
          (flutter * 0.95 - aim.bodyX * 0.35) * (0.45 + 0.55 * sway),
          sideways * 0.85 - velocity.bodyX * 2.5 * strength,
        ) *
        (0.3 + 0.7 * strength),
      tail: swing(
        "tail",
        (tailWag + motion.tailWagAdd + flutter * 0.72 - aim.bodyZ * 0.38) *
          sway,
        (-velocity.bodyX * 3.0 + vertical * 0.35) * strength * sway,
      ),
      tailWave: swing(
        "tailWave",
        Math.sin(time * 3.6) * 0.2 * sway + flutter * 0.45,
        -velocity.bodyX * 2.2 * strength * sway,
      ),
      armL: swing("armL", 0, vertical * 0.65 + sideways * 0.3) * strength,
      armR: swing("armR", 0, vertical * 0.65 - sideways * 0.3) * strength,
      hairFrontTip: tip("hairFront"),
      hairSideLTip: tip("hairSideL"),
      hairSideRTip: tip("hairSideR"),
      hairBackTip: tip("hairBack"),
    };
  }
}
