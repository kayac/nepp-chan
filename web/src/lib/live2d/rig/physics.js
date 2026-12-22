// Second-order spring-damper physics, auto-blink, breathing & procedural motions

import { createMotionOutput, MOTION_BY_ID } from "./motions.js";

// Between about 0.06 and 0.3 the squashed open eye and the closed-eye stroke are drawn half-blended, which reads as
// half-lidded. While a motion is closing the eyes, pass through that range quickly instead of holding in it.
// Between about 0.05 and 0.2 the closed and open mouth images are drawn on top of each other, so a motion's mouth is
// either shut or clearly open.
export function motionMouthOverlay(open) {
  return open < 0.1 ? 0 : Math.max(open, 0.22);
}

export function closeEyeOverlay(base, close) {
  const open = base * (1 - close);
  if (close <= 0 || open >= 0.4) return open;
  const t = Math.max(0, Math.min(1, (open - 0.25) / 0.15));
  return 0.4 * t * t * (3 - 2 * t);
}

export const ARM_B_SHOW_AT = 0.58;
export const ARM_B_HIDE_BELOW = 0.5;
// Live2D crossfades A/B arms over 0.5s because there the two overlap. Here they do not: both stick out over the dark
// background, where a half-transparent white arm reads as a grey ghost, so they swap in one frame. The jointed arm
// stays until the resting arm is fully back, so a non-zero fade only ever makes the resting arm see-through.
const ARM_FADE_SEC = 0;

function approach(value, target, sec, dt) {
  if (sec <= 0) return target;
  const stepSize = dt / sec;
  return value < target
    ? Math.min(target, value + stepSize)
    : Math.max(target, value - stepSize);
}

// The shoulder sits under the scarf, so turning it further than this puts the paw behind the head.
export function armBAngles(lift) {
  const u = Math.max(
    0,
    Math.min(1, (lift - ARM_B_HIDE_BELOW) / (1 - ARM_B_HIDE_BELOW)),
  );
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
    // Clamp extreme instability
    if (this.x > 4) this.x = 4;
    if (this.x < -4) this.x = -4;
    return this.x;
  }

  reset() {
    this.x = 0;
    this.v = 0;
  }
}

export class RigPhysics {
  // hairChain false: the hair before the pendulum change (no tip link, no extra pull from head turns)
  constructor({ hairChain = true } = {}) {
    this.hairChain = hairChain;
    this.time = 0;
    this.motionTime = 0;
    this.prevHeadX = 0;
    this.prevHeadY = 0;
    this.prevHeadZ = 0;
    this.prevBodyX = 0;
    this.prevHopY = 0;
    this.motionFinished = false;
    this.armSwitchL = new ArmSwitch();
    this.armSwitchR = new ArmSwitch();

    // Auto-blink state
    this.blinkTimer = 2.4;
    this.blinkPhase = -1; // -1 = idle, 0..1 = blinking
    this.blinkDuration = 0.16;

    // Independent spring oscillators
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
    // Second link of each hair pendulum: it chases its root spring, softer, so the tips keep swinging after the root
    // has settled (Live2D's multi-pendulum hair) instead of the whole strand bending as one stiff piece.
    this.hairTips = {
      hairFront: new Spring1D(62, 6.4),
      hairSideL: new Spring1D(48, 5.2),
      hairSideR: new Spring1D(44, 4.9),
      hairBack: new Spring1D(42, 5.0),
    };
  }

  reset() {
    this.motionTime = 0;
    this.armSwitchL = new ArmSwitch();
    this.armSwitchR = new ArmSwitch();
    this.prevHeadX = 0;
    this.prevHeadY = 0;
    this.prevHeadZ = 0;
    this.prevBodyX = 0;
    this.prevHopY = 0;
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
    const safeDt = Math.min(Math.max(dt, 0.001), 0.04);
    this.time += safeDt;
    if (state.activeMotion) {
      this.motionTime += safeDt;
    }

    const motion = this.evaluateMotion(state.activeMotion, this.motionTime);
    const motionDef = state.activeMotion
      ? MOTION_BY_ID.get(state.activeMotion)
      : null;
    this.motionFinished = Boolean(
      motionDef?.duration && this.motionTime >= motionDef.duration,
    );

    // Organic breathing signal (0..1)
    const breathSpeed = state.extra.sleepZzz > 0.5 ? 1.35 : 2.15;
    const breathWave = 0.5 - 0.5 * Math.cos(this.time * breathSpeed);
    const breathAmt = state.params.breath * breathWave;

    // Auto-blink evaluation
    let blinkMult = 1.0;
    if (state.autoBlink && state.extra.sleepZzz < 0.5) {
      if (this.blinkPhase < 0) {
        this.blinkTimer -= safeDt;
        if (this.blinkTimer <= 0) {
          this.blinkPhase = 0;
          this.blinkTimer = 2.6 + Math.random() * 3.4;
        }
      } else {
        this.blinkPhase += safeDt / this.blinkDuration;
        if (this.blinkPhase >= 1) {
          this.blinkPhase = -1;
        } else {
          // Smooth close & open curve
          const c = Math.sin(this.blinkPhase * Math.PI);
          blinkMult = 1 - c ** 0.75;
        }
      }
    }

    // Combined effective pose values (user sliders + mouse tracking + active motion)
    const mouseHeadX = state.mouseTrack ? state.mouse.x * 16 : 0;
    const mouseHeadY = state.mouseTrack ? state.mouse.y * 12 : 0;
    const mouseHeadZ = state.mouseTrack ? -state.mouse.x * 5 : 0;
    const mouseGazeX = state.mouseTrack ? state.mouse.x * 0.72 : 0;
    const mouseGazeY = state.mouseTrack ? state.mouse.y * 0.58 : 0;

    const lip = state.lipSync || {
      vowel: "closed",
      open: state.params.mouthOpen,
      energy: 0,
      weights: {
        a: state.params.mouthOpen > 0.04 ? 1 : 0,
        i: 0,
        u: 0,
        e: 0,
        o: 0,
      },
      isSpeaking: false,
    };

    // Subtle lively head & arm emphasis when speaking via text/mic lip-sync
    const speakPulse =
      lip.isSpeaking && state.activeMotion !== "talk" ? lip.energy : 0;
    const speakHeadY = speakPulse * Math.sin(this.time * 8.5) * 3.2;
    const speakHeadZ = speakPulse * Math.sin(this.time * 3.7) * 3.0;
    const motionMovesArms =
      motion.armRaiseAdd !== 0 ||
      motion.armRaiseLAdd !== 0 ||
      motion.armRaiseRAdd !== 0;
    const speakArm = motionMovesArms ? 0 : speakPulse * 0.1;

    const headX = clamp(
      state.params.headX + mouseHeadX + motion.headX,
      -35,
      35,
    );
    const headY = clamp(
      state.params.headY + mouseHeadY + motion.headY + speakHeadY,
      -35,
      35,
    );
    const headZ = clamp(
      state.params.headZ + mouseHeadZ + motion.headZ + speakHeadZ,
      -35,
      35,
    );
    const bodyX = clamp(
      state.params.bodyX +
        motion.bodyX +
        (state.mouseTrack ? state.mouse.x * 0.1 : 0),
      -1.2,
      1.2,
    );
    const bodyZ = clamp(
      state.params.bodyZ +
        motion.bodyZ +
        (state.mouseTrack ? state.mouse.x * 0.14 : 0),
      -1.2,
      1.2,
    );
    const gazeX = clamp(state.params.gazeX + mouseGazeX + motion.gazeX, -1, 1);
    const gazeY = clamp(state.params.gazeY + mouseGazeY + motion.gazeY, -1, 1);
    const motionMouth = lip.isSpeaking
      ? 0
      : motionMouthOverlay(motion.mouthOpen);
    const mouthOpen = clamp(
      Math.max(state.params.mouthOpen, motionMouth, lip.open),
      0,
      1,
    );
    const wind = clamp(state.params.wind + motion.windAdd, -1.4, 1.4);

    // Compute velocities for secondary spring impulses
    const vHeadX = (headX - this.prevHeadX) / safeDt;
    const vHeadY = (headY - this.prevHeadY) / safeDt;
    const vHeadZ = (headZ - this.prevHeadZ) / safeDt;
    const vBodyX = (bodyX - this.prevBodyX) / safeDt;
    const vHopY = (motion.hopY - this.prevHopY) / safeDt;

    this.prevHeadX = headX;
    this.prevHeadY = headY;
    this.prevHeadZ = headZ;
    this.prevBodyX = bodyX;
    this.prevHopY = motion.hopY;

    const phys = state.params.physicsStrength;
    const swayMult = state.params.hairTailSway;

    // Multi-frequency wind flutter
    const windFlutter =
      wind *
      (0.85 +
        0.25 * Math.sin(this.time * 5.3) +
        0.15 * Math.sin(this.time * 8.9 + 1.2));
    const idleTailWag =
      (Math.sin(this.time * 2.15) * 0.24 +
        Math.sin(this.time * 4.3 + 0.7) * 0.06) *
      swayMult *
      (0.35 + 0.65 * Math.min(1, phys + 0.25));

    // Gravity + inertia targets for hair, scarf, beret, ear, tail
    const headTiltRad = (headZ * Math.PI) / 180;
    const lateralImpulse =
      (-vHeadX * 0.032 - vHeadZ * 0.045 - vBodyX * 2.1) * phys;
    // Hair hangs from the turning head, so a head turn swings it much harder than it nudges the ear or beret.
    const hairImpulse = this.hairChain
      ? lateralImpulse + -vHeadX * HAIR_TURN_INERTIA * phys
      : lateralImpulse;
    const verticalImpulse = (-vHeadY * 0.032 - vHopY * 0.015) * phys;

    const hairFrontTarget =
      (-headTiltRad * 0.55 + windFlutter * 0.58) * swayMult;
    const hairSideLTarget =
      (-headTiltRad * 0.75 + windFlutter * 0.78) * swayMult;
    const hairSideRTarget =
      (-headTiltRad * 0.85 + windFlutter * 0.92) * swayMult;
    const hairBackTarget = (-headTiltRad * 0.6 + windFlutter * 0.65) * swayMult;
    const scarfTarget =
      (windFlutter * 0.95 - bodyX * 0.35) * (0.45 + 0.55 * swayMult);
    const tailTarget =
      (idleTailWag + motion.tailWagAdd + windFlutter * 0.72 - bodyZ * 0.38) *
      swayMult;

    const s = this.springs;
    const physOut = {
      hairFront:
        s.hairFront.step(
          hairFrontTarget,
          hairImpulse * 0.7 * swayMult,
          safeDt,
        ) * phys,
      hairSideL:
        s.hairSideL.step(
          hairSideLTarget,
          hairImpulse * 0.95 * swayMult,
          safeDt,
        ) * phys,
      hairSideR:
        s.hairSideR.step(
          hairSideRTarget,
          hairImpulse * 1.1 * swayMult,
          safeDt,
        ) * phys,
      hairBack:
        s.hairBack.step(hairBackTarget, hairImpulse * 0.8 * swayMult, safeDt) *
        phys,
      ear:
        s.ear.step(
          windFlutter * 0.28 + Math.sin(this.time * 1.7) * 0.03,
          lateralImpulse * 0.5 + verticalImpulse * 0.45,
          safeDt,
        ) * phys,
      beret:
        s.beret.step(
          windFlutter * 0.22 - headTiltRad * 0.14,
          lateralImpulse * 0.45,
          safeDt,
        ) * phys,
      beretBounce: s.beretBounce.step(0, verticalImpulse * 0.85, safeDt) * phys,
      scarfTail:
        s.scarfTail.step(
          scarfTarget,
          lateralImpulse * 0.85 - vBodyX * 2.5 * phys,
          safeDt,
        ) *
        (0.3 + 0.7 * phys),
      tail: s.tail.step(
        tailTarget,
        (-vBodyX * 3.0 + verticalImpulse * 0.35) * phys * swayMult,
        safeDt,
      ),
      tailWave: s.tailWave.step(
        Math.sin(this.time * 3.6) * 0.2 * swayMult + windFlutter * 0.45,
        -vBodyX * 2.2 * phys * swayMult,
        safeDt,
      ),
      armL:
        s.armL.step(0, verticalImpulse * 0.65 + lateralImpulse * 0.3, safeDt) *
        phys,
      armR:
        s.armR.step(0, verticalImpulse * 0.65 - lateralImpulse * 0.3, safeDt) *
        phys,
    };
    for (const [key, tip] of Object.entries(this.hairTips)) {
      physOut[`${key}Tip`] = this.hairChain
        ? (tip.step(s[key].x, 0, safeDt) - s[key].x) * phys
        : 0;
    }

    const eyeLeftOpen = clamp(
      closeEyeOverlay(state.params.eyeLeftOpen * blinkMult, motion.eyeCloseL),
      0,
      1.25,
    );
    const eyeRightOpen = clamp(
      closeEyeOverlay(state.params.eyeRightOpen * blinkMult, motion.eyeCloseR),
      0,
      1.25,
    );
    const hasFaceOverlay =
      motion.smileEye > 0 || motion.browVisible > 0 || motion.poutMouth > 0;
    const extra = hasFaceOverlay
      ? {
          ...state.extra,
          smileEye: Math.max(state.extra.smileEye, motion.smileEye),
          browVisible: Math.max(state.extra.browVisible, motion.browVisible),
          poutMouth: Math.max(state.extra.poutMouth, motion.poutMouth),
        }
      : state.extra;
    const armBase = state.extra.armRaise + motion.armRaiseAdd + speakArm;

    return {
      time: this.time,
      headX,
      headY,
      headZ,
      bodyX,
      bodyZ,
      gazeX,
      gazeY,
      brow: motion.browAdd
        ? clamp(state.params.brow + motion.browAdd, -1, 1)
        : state.params.brow,
      mouthOpen,
      cheek: motion.cheekAdd
        ? clamp(state.params.cheek + motion.cheekAdd, 0, 1)
        : state.params.cheek,
      eyeLeftOpen,
      eyeRightOpen,
      breathAmt,
      wind,
      hopY: motion.hopY,
      squash: motion.squash,
      armRaise: clamp(armBase, -0.2, 1.2),
      armRaiseL: clamp(armBase + motion.armRaiseLAdd, -0.2, 1.2),
      armRaiseR: clamp(armBase + motion.armRaiseRAdd, -0.2, 1.2),
      armWaveL: motion.armWaveL,
      armWaveR: motion.armWaveR,
      armSwitchL: this.armSwitchL.step(
        clamp(armBase + motion.armRaiseLAdd, -0.2, 1.2),
        safeDt,
      ),
      armSwitchR: this.armSwitchR.step(
        clamp(armBase + motion.armRaiseRAdd, -0.2, 1.2),
        safeDt,
      ),
      elbowL: motion.elbowL,
      elbowR: motion.elbowR,
      wristL: motion.wristL,
      wristR: motion.wristR,
      extra,
      lipSync: lip,
      physics: physOut,
    };
  }
}

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}
