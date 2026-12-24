import type { Point } from "./camera";
import neppchanTrimOffsets from "./neppchanTrimOffsets.json";
import { PARTS } from "./rig/rig-config";

type LoadedPart = Extract<(typeof PARTS)[number], { visible: true }>;

export type PartId = LoadedPart["id"];

export interface Character {
  basePath: string;
  trimOffsets?: Record<string, Point>;
  partOverrides?: Partial<Record<PartId, string>>;
}

export const NEPPCHAN: Character = {
  basePath: "/live2d/neppchan",
  trimOffsets: neppchanTrimOffsets,
};

export const partSources = ({
  basePath,
  trimOffsets = {},
  partOverrides = {},
}: Character) =>
  PARTS.filter((part) => part.visible).map(({ id, file }) => {
    const override = partOverrides[id];
    return override
      ? { id, src: override }
      : { id, src: `${basePath}/${file}`, at: trimOffsets[file] };
  });

export interface Part {
  image: HTMLImageElement;
  at: Point;
}

export type Parts = Record<PartId, Part>;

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
