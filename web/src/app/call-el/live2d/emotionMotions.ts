import { EMOTION_LABELS } from "@nepp-chan/shared/constants/emotions";
import { motionDuration } from "~/lib/live2d/feelings";

/** calm は判定では選ばれない。気持ちを読み取れなかったときに使う */
export const FACE_LABELS = { calm: "おだやか", ...EMOTION_LABELS } as const;

export type Face = keyof typeof FACE_LABELS;

interface Act {
  motion: string;
  whileTalking: boolean;
}

/** null は状態ごとの動きのまま。笑っていない顔は、途中でいつもの笑った口に戻ると気持ちが逆に見えるので続ける */
export const EMOTION_ACTS: Record<Face, Act | null> = {
  neutral: null,
  calm: { motion: "serene", whileTalking: true },
  greeting: { motion: "wave_hello", whileTalking: false },
  joy: { motion: "joy_bounce", whileTalking: false },
  fun: { motion: "merry", whileTalking: false },
  shy: { motion: "bashful", whileTalking: true },
  cheer: { motion: "rally", whileTalking: false },
  guide: { motion: "guide_point", whileTalking: false },
  thinking: { motion: "ponder", whileTalking: true },
  surprise: { motion: "startle", whileTalking: false },
  serious: { motion: "grave", whileTalking: true },
  pout: { motion: "sulk", whileTalking: true },
  scolded: { motion: "shrink", whileTalking: true },
  comfort: { motion: "soothe", whileTalking: true },
  letdown: { motion: "letdown", whileTalking: true },
  sad: { motion: "sorrow", whileTalking: true },
  apology: { motion: "sorry", whileTalking: true },
  troubled: { motion: "bothered", whileTalking: true },
};

const LOOP_ONCE_SECONDS = 3;

/** 終わりの無い動きを 1 回だけ見せるときは、決まった長さで切り上げる */
export const onceSeconds = (motionId: string) =>
  motionDuration(motionId) ?? LOOP_ONCE_SECONDS;
