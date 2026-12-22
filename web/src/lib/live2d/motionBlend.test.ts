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
    expect(play("sorrow", 2).pose.extra.mouthFrown).toBe(1);
    expect(play("joy_bounce", 2).pose.extra.mouthFrown).toBe(0);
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

  it.each([
    ["終わりのある気持ちの動き", "startle", true],
    ["続く気持ちの動き", "sorry", false],
  ])("%sの終わりを知らせる", (_, motionId, finished) => {
    expect(play(motionId, 3).physics.motionFinished).toBe(finished);
  });

  it("動きを切り替えると再生位置が先頭に戻る", () => {
    const { physics } = leanThenStop();
    expect(physics.motionTime).toBe(0);
  });
});
