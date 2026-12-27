import type { Point } from "./camera";
import neppchanTrimOffsets from "./neppchanTrimOffsets.json";
import newyearTrimOffsets from "./newyearTrimOffsets.json";
import { KIMONO_PART_IDS } from "./rig/kimono-config";
import { PARTS } from "./rig/rig-config";

type LoadedPart = Extract<(typeof PARTS)[number], { visible: true }>;

export type PartId = LoadedPart["id"];

export type KimonoPartId = (typeof KIMONO_PART_IDS)[number];

interface PartFolder {
  basePath: string;
  trimOffsets?: Record<string, Point>;
}

export interface Character extends PartFolder {
  kimono?: Required<PartFolder>;
  partOverrides?: Partial<Record<PartId, string>>;
}

export const NEPPCHAN: Character = {
  basePath: "/live2d/neppchan",
  trimOffsets: neppchanTrimOffsets,
};

export const NEPPCHAN_NEWYEAR: Character = {
  ...NEPPCHAN,
  kimono: {
    basePath: "/live2d/neppchan-newyear",
    trimOffsets: newyearTrimOffsets,
  },
};

const usualFiles = PARTS.filter((part) => part.visible);
const kimonoFiles = KIMONO_PART_IDS.map((id) => ({ id, file: `${id}.webp` }));

export const partSources = ({
  basePath,
  trimOffsets = {},
  partOverrides = {},
  kimono,
}: Character) => {
  const overrides: Partial<Record<PartId | KimonoPartId, string>> =
    partOverrides;
  return [...usualFiles, ...(kimono ? kimonoFiles : [])].map(({ id, file }) => {
    const override = overrides[id];
    if (override) return { id, src: override };
    const folder =
      kimono && file in kimono.trimOffsets ? kimono : { basePath, trimOffsets };
    return {
      id,
      src: `${folder.basePath}/${file}`,
      at: folder.trimOffsets[file],
    };
  });
};

export interface Part {
  image: HTMLImageElement;
  at: Point;
}

export type Parts = Record<PartId, Part> & Partial<Record<KimonoPartId, Part>>;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`画像を読み込めません: ${src}`));
    image.src = src;
  });

export const loadParts = async (character: Character) =>
  Object.fromEntries(
    await Promise.all(
      partSources(character).map(async ({ id, src, at = { x: 0, y: 0 } }) => [
        id,
        { image: await loadImage(src), at },
      ]),
    ),
  ) as Parts;
