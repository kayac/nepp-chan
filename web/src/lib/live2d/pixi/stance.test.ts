import { describe, expect, it } from "vitest";
import { BlendedPhysics } from "../motionBlend";
import { createDefaultParams, EXPRESSIONS } from "../rig/rig-config";
import { stanceOf } from "./stance";

const stanceAt = (head: { headX?: number; headY?: number } = {}) => {
  const pose = new BlendedPhysics().step(1 / 60, {
    params: createDefaultParams(),
    extra: { ...EXPRESSIONS[0].extra },
    activeMotion: null,
    autoBlink: false,
    mouseTrack: false,
    mouse: { x: 0, y: 0 },
  });
  return stanceOf({ ...pose, headX: 0, headY: 0, headZ: 0, bodyZ: 0, ...head });
};

describe("stanceOf", () => {
  const turnAt = (headX: number) => stanceAt({ headX }).hx;

  it("右へは、向き切ったあと回り方がゆるくなる", () => {
    const before = turnAt(20) - turnAt(12);
    const after = turnAt(28) - turnAt(20);
    expect(after).toBeGreaterThan(0);
    expect(after).toBeLessThan(before / 2);
  });

  it("左へは最後まで同じ割合で回る", () => {
    expect(turnAt(-15)).toBeLessThan(0);
    expect(turnAt(-30)).toBeCloseTo(turnAt(-15) * 2);
  });

  it("正面では顔を曲げない", () => {
    const { turned, move } = stanceAt();
    expect(turned).toBe(false);
    expect(move(406, 290)).toEqual([406, 290]);
  });

  it.each([
    ["右", { headX: 15 }, 1, 0],
    ["左", { headX: -15 }, -1, 0],
    ["上", { headY: 15 }, 0, -1],
    ["下", { headY: -15 }, 0, 1],
  ])("%sを向くと、顔のまん中が体の上でもその向きへ動く", (_, head, x, y) => {
    const front = stanceAt().toBody([406, 290]);
    const turned = stanceAt(head).toBody([406, 290]);
    expect(Math.sign(Math.round(turned[0] - front[0]))).toBe(x);
    expect(Math.sign(Math.round(turned[1] - front[1]))).toBe(y);
  });
});
