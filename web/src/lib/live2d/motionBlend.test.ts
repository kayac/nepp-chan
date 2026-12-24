import { describe, expect, it } from "vitest";
import { createFeelingOutput } from "./feelings";
import { BlendedPhysics, mixMotion } from "./motionBlend";
import { createDefaultParams, EXPRESSIONS } from "./rig/rig-config";

const DT = 1 / 60;

const createState = (activeMotion: string | null) => ({
  params: createDefaultParams(),
  extra: { ...EXPRESSIONS[0].extra },
  activeMotion,
  autoBlink: false,
  mouseTrack: false,
  mouse: { x: 0, y: 0 },
});

describe("mixMotion", () => {
  const from = { ...createFeelingOutput(), headZ: 10 };
  const to = { ...createFeelingOutput(), headZ: -10 };

  it.each([
    [0, 10],
    [0.5, 0],
    [1, -10],
    [3, -10],
  ])("進み具合 %s のとき headZ は %s", (progress, expected) => {
    expect(mixMotion(from, to, progress).headZ).toBeCloseTo(expected);
  });

  it("落ちる涙は、別の動きに変わっても上へ戻らず、その場で薄くなる", () => {
    const crying = { ...createFeelingOutput(), tears: 1, tearFall: 0.6 };
    const half = mixMotion(crying, createFeelingOutput(), 0.5);
    expect(half).toMatchObject({ tears: 0.5, tearFall: 0.6 });
    expect(mixMotion(crying, createFeelingOutput(), 1).tearFall).toBe(0);
  });
});

describe("BlendedPhysics", () => {
  const leanThenStop = () => {
    const physics = new BlendedPhysics();
    const state = createState("listen_lean");
    let pose = physics.step(DT, state);
    for (let i = 0; i < 120; i++) pose = physics.step(DT, state);
    const leaning = pose.headZ;
    state.activeMotion = null;
    physics.startMotion();
    return { physics, state, leaning };
  };

  it("動きを切り替えた直後に頭の傾きが飛ばない", () => {
    const { physics, state, leaning } = leanThenStop();
    expect(leaning).toBeGreaterThan(8);
    expect(Math.abs(physics.step(DT, state).headZ - leaning)).toBeLessThan(1);
  });

  it("つなぎ終わると次の動きの姿勢になる", () => {
    const { physics, state } = leanThenStop();
    let pose = physics.step(DT, state);
    for (let i = 0; i < 60; i++) pose = physics.step(DT, state);
    expect(pose.headZ).toBeCloseTo(0);
  });

  const play = (motionId: string, seconds: number) => {
    const physics = new BlendedPhysics();
    const state = createState(motionId);
    physics.startMotion();
    let pose = physics.step(DT, state);
    for (let t = DT; t < seconds; t += DT) pose = physics.step(DT, state);
    return { physics, pose };
  };

  it("笑っていない口は、その顔のときだけ描画に渡る", () => {
    expect(play("sorrow", 2).pose.extra.mouthFrown).toBeGreaterThan(0.5);
    expect(play("joy_bounce", 2).pose.extra.mouthFrown).toBe(0);
  });

  it("眉を濃くするリグの動きでも、眉は表情の薄さで描く", () => {
    expect(play("cheer", 1).pose.extra.browVisible).toBe(
      EXPRESSIONS[0].extra.browVisible,
    );
  });

  it("驚くと黒目が小さくなる", () => {
    expect(play("startle", 1).pose.extra.irisScale).toBeLessThan(0.8);
    expect(play("talk", 1).pose.extra.irisScale).toBe(1);
  });

  it("まぶたの下がりは、その顔のときだけ描画に渡る", () => {
    expect(play("letdown", 2).pose.extra.lid).toBeGreaterThan(0.1);
    expect(play("talk", 2).pose.extra.lid).toBe(0);
  });

  const LOWERED = ["shrink", "sorrow", "letdown", "sorry"];

  it.each(LOWERED.flatMap((from) => LOWERED.map((to) => [from, to] as const)))(
    "目を伏せた %s から %s へ移るあいだ、目が開かない",
    (from, to) => {
      const { physics } = play(from, 1.2);
      physics.startMotion();
      const state = createState(to);
      for (let t = 0; t < 1.2; t += DT)
        expect(physics.step(DT, state).extra.castDown).toBeGreaterThan(0.6);
    },
  );

  it("口を開けた表情でも、話しているあいだは声に合わせて口を閉じる", () => {
    const state = createState(null);
    const surprised = { ...state, params: { ...state.params, mouthOpen: 0.8 } };
    const weights = { a: 0, i: 0, u: 0, e: 0, o: 0 };
    const lipSync = { open: 0, energy: 0, weights, isSpeaking: true };
    const mouthOf = (next: typeof surprised) =>
      new BlendedPhysics().step(DT, next).mouthOpen;
    expect(mouthOf(surprised)).toBe(0.8);
    expect(mouthOf({ ...surprised, lipSync } as typeof surprised)).toBe(0);
  });

  it("1 回で終わる気持ちの動きは、終わりを知らせる", () => {
    expect(play("startle", 3).physics.motionFinished).toBe(true);
  });

  it("続く気持ちの動きは、終わりを知らせない", () => {
    expect(play("sorry", 3).physics.motionFinished).toBe(false);
  });

  it("終わった動きも、始め直せば先頭から動く", () => {
    const { physics } = play("startle", 3);
    physics.startMotion();
    physics.step(DT, createState("startle"));
    expect(physics.motionFinished).toBe(false);
  });
});
