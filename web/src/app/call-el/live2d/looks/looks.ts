import type { Expression, Motion } from "~/lib/live2d/createRig";
import { FEELINGS } from "~/lib/live2d/feelings";
import { MOTION_LIBRARY } from "~/lib/live2d/rig/motions";
import { EXPRESSIONS } from "~/lib/live2d/rig/rig-config";
import { CALL_VIEWS, NEWYEAR_CARD_MOTION } from "../callState";
import { EMOTION_ACTS, FACE_LABELS, type Face } from "../emotionMotions";

interface Look {
  label: string;
  motion: Motion | null;
  expression?: Expression;
}

const [, ...unusedExpressions] = EXPRESSIONS;
const FACES = Object.keys(EMOTION_ACTS) as Face[];

const moving = (label: string, id?: string): Look => ({
  label,
  motion: id ? { id, repeat: true } : null,
});

const replyMotions = new Set(FACES.map((face) => EMOTION_ACTS[face]?.motion));
const stateMotions = new Set(
  [
    ...Object.values(CALL_VIEWS).map(({ motion }) => motion),
    NEWYEAR_CARD_MOTION,
  ].map(({ id }) => id),
);
const unusedFeelings = Object.keys(FEELINGS).filter(
  (id) => !replyMotions.has(id),
);
const otherMotions = MOTION_LIBRARY.filter(({ id }) => !replyMotions.has(id));

export const LOOK_GROUPS = [
  {
    title: "返事の表情",
    looks: FACES.map((face) =>
      moving(FACE_LABELS[face], EMOTION_ACTS[face]?.motion),
    ),
  },
  {
    title: "通話中の動き",
    looks: otherMotions
      .filter(({ id }) => stateMotions.has(id))
      .map(({ label, id }) => moving(label, id)),
  },
  {
    title: "まだ使っていない動き",
    looks: otherMotions
      .filter(({ id }) => !stateMotions.has(id))
      .map(({ label, id }) => moving(label, id)),
  },
  {
    title: "まだ使っていない表情",
    looks: [
      ...unusedFeelings.map((id) => moving(id, id)),
      ...unusedExpressions.map(
        (expression): Look => ({
          label: expression.label,
          motion: null,
          expression,
        }),
      ),
    ],
  },
];
