import { describe, expect, it } from "vitest";
import { FEELINGS } from "~/lib/live2d/feelings";
import { MOTION_LIBRARY } from "~/lib/live2d/rig/motions";
import { EXPRESSIONS } from "~/lib/live2d/rig/rig-config";
import { CALL_VIEWS } from "../callState";
import { EMOTION_ACTS } from "../emotionMotions";
import { LOOK_GROUPS } from "./looks";

const motionsIn = (title: string) =>
  LOOK_GROUPS.filter((group) => group.title === title).flatMap(({ looks }) =>
    looks.flatMap(({ motion }) => (motion ? [motion.id] : [])),
  );
const everyLook = LOOK_GROUPS.flatMap(({ looks }) => looks);

describe("LOOK_GROUPS", () => {
  it("登録した動きと表情が、どれも 1 回だけ出る", () => {
    const motions = everyLook.flatMap(({ motion }) =>
      motion ? [motion.id] : [],
    );
    expect(new Set(motions).size).toBe(motions.length);
    expect(motions).toEqual(
      expect.arrayContaining([
        ...Object.keys(FEELINGS),
        ...MOTION_LIBRARY.map(({ id }) => id),
      ]),
    );
    const [, ...unused] = EXPRESSIONS;
    expect(everyLook.flatMap(({ expression }) => expression ?? [])).toEqual(
      unused,
    );
  });

  it("通話で使う動きは、まだ使っていない動きに入れない", () => {
    const unused = motionsIn("まだ使っていない動き");
    const used = [
      ...Object.values(EMOTION_ACTS).map((act) => act?.motion),
      ...Object.values(CALL_VIEWS).map(({ motion }) => motion.id),
    ];
    expect(unused.length).toBeGreaterThan(0);
    expect(unused.filter((id) => used.includes(id))).toEqual([]);
  });
});
