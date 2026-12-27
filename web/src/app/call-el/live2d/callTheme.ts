import type { Camera, Size } from "~/lib/live2d/camera";
import {
  type Character,
  NEPPCHAN,
  NEPPCHAN_NEWYEAR,
} from "~/lib/live2d/character";
import { getCurrentSearchParams } from "~/lib/redirect";
import { newyearContext } from "./newyear/openingContext";
import { cameraFor, newyearCameraFor } from "./screen/stageLayout";

export interface OpeningContext {
  onConnect: string;
  isGreeting: (reply: string) => boolean;
  afterGreeting: string;
}

export interface CallTheme {
  id: string;
  character: Character;
  cameraFor: (size: Size) => Camera;
  openingContext: () => OpeningContext | undefined;
}

export const CALL_THEMES = {
  usual: {
    id: "usual",
    character: NEPPCHAN,
    cameraFor,
    openingContext: () => undefined,
  },
  newyear: {
    id: "newyear",
    character: NEPPCHAN_NEWYEAR,
    cameraFor: newyearCameraFor,
    openingContext: newyearContext,
  },
} as const satisfies Record<string, CallTheme>;

export type CallThemeId = keyof typeof CALL_THEMES;

const DEFAULT_THEME: CallThemeId = "usual";

const isThemeId = (id: string | null): id is CallThemeId =>
  id !== null && Object.hasOwn(CALL_THEMES, id);

export const currentCallTheme = () => {
  const id = getCurrentSearchParams().get("theme");
  return CALL_THEMES[isThemeId(id) ? id : DEFAULT_THEME];
};
