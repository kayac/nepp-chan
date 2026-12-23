import type { Point } from "./camera";
import neppchanTrimOffsets from "./neppchanTrimOffsets.json";
import { PARTS } from "./rig/rig-config";
import { placeTrimmed } from "./trimmedParts";

export interface Character {
  basePath: string;
  trimOffsets?: Record<string, Point>;
  partOverrides?: Record<string, string>;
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

export type PartImages = Record<string, HTMLImageElement>;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`画像を読み込めません: ${src}`));
    image.src = src;
  });

export const loadPartImages = async (
  character: Character,
): Promise<PartImages> =>
  Object.fromEntries(
    await Promise.all(
      partSources(character).map(async ({ id, src, at }) => {
        const image = await loadImage(src);
        return [id, at ? placeTrimmed(image, at) : image] as const;
      }),
    ),
  );
