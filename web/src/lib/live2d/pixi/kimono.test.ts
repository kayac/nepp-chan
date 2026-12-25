import { Rectangle, Texture } from "pixi.js";
import { describe, expect, it, vi } from "vitest";
import { BlendedPhysics } from "../motionBlend";
import { MOTION_BY_ID } from "../rig/motions";
import { createDefaultParams, EXPRESSIONS } from "../rig/rig-config";
import { collarLean, Kimono, sleeveTurn } from "./kimono";
import { Painter } from "./painter";
import { SIDES, stanceOf } from "./stance";

const DT = 1 / 30;
const DEGREE = Math.PI / 180;

const stancesOf = (activeMotion: string | null, params = {}, frames = 90) => {
  const physics = new BlendedPhysics();
  const state = {
    params: { ...createDefaultParams(), ...params },
    extra: { ...EXPRESSIONS[0].extra },
    activeMotion,
    autoBlink: false,
    mouseTrack: false,
    mouse: { x: 0, y: 0 },
  };
  return Array.from({ length: frames }, () =>
    stanceOf(physics.step(DT, state)),
  );
};

const drawnBy = (activeMotion: string) => {
  const names = new Map<unknown, string>();
  const textures = new Proxy({} as Record<string, Texture>, {
    get: (made, id: string) => {
      made[id] ??= new Texture({ trim: new Rectangle(0, 0, 8, 8) });
      names.set(made[id], id);
      return made[id];
    },
  }) as ConstructorParameters<typeof Kimono>[0];
  const kimono = new Kimono(textures);
  const painter = new Painter();
  const drawn: (string | undefined)[] = [];
  const note = (texture: Texture) => {
    drawn.push(names.get(texture));
  };
  vi.spyOn(painter, "drawImage").mockImplementation(note);
  vi.spyOn(painter, "drawMesh").mockImplementation(note);
  const stance = stancesOf(activeMotion, {}, 30).at(-1);
  if (!stance) throw new Error("姿勢が無い");
  kimono.drawSkirt(painter, stance);
  kimono.drawTop(painter, stance);
  return drawn;
};

describe("着物を描く順番", () => {
  it.each([
    [
      "腕を下ろす",
      "breeze",
      ["body_legs", "scarf_collar", "arm_left_seamless", "arm_right_full"],
    ],
    [
      "左手を上げる",
      "wave_bye",
      [
        "armB_left_upper",
        "armB_left_hand",
        "armB_left_fore",
        "body_legs",
        "scarf_collar",
        "arm_right_full",
      ],
    ],
    [
      "右手を上げる",
      "wave_hello",
      [
        "armB_right_upper",
        "armB_right_hand",
        "armB_right_fore",
        "right_body_legs",
        "collar_raised_scarf_collar",
        "arm_left_seamless",
      ],
    ],
    [
      "両手を上げる",
      "banzai",
      [
        "both_armB_left_upper",
        "both_armB_left_hand",
        "both_armB_left_fore",
        "both_armB_right_upper",
        "both_armB_right_hand",
        "both_armB_right_fore",
        "right_body_legs",
        "collar_raised_scarf_collar",
      ],
    ],
  ])("%s", (_, motion, order) => {
    expect(drawnBy(motion)).toEqual(order);
  });
});

describe("sleeveTurn", () => {
  it("どの動きでも、たもとが持ち上がらない範囲に収まる", () => {
    for (const id of MOTION_BY_ID.keys()) {
      for (const stance of stancesOf(id)) {
        for (const side of SIDES) {
          const { shoulder, wrist } = sleeveTurn(stance, side);
          expect(Math.abs(shoulder)).toBeLessThanOrEqual(1.65 * DEGREE);
          expect(Math.abs(wrist)).toBeLessThanOrEqual(18 * DEGREE);
        }
      }
    }
  });

  it("手を振ると、手首が左右に 10 度以上振れる", () => {
    const wrists = stancesOf("wave_hello").map(
      (stance) => sleeveTurn(stance, "right").wrist,
    );
    expect(Math.min(...wrists)).toBeLessThan(-10 * DEGREE);
    expect(Math.max(...wrists)).toBeGreaterThan(10 * DEGREE);
  });
});

describe("collarLean", () => {
  it("首の側だけが頭についていき、帯の側は動かない", () => {
    const [stance] = stancesOf(null, { headX: 25, headZ: 15 }, 1);
    const lean = collarLean(stance);
    expect(lean(413).x).toBeGreaterThan(5);
    expect(lean(516)).toEqual({ x: 0, y: 0 });
    expect(lean(532)).toEqual({ x: 0, y: 0 });
  });
});
