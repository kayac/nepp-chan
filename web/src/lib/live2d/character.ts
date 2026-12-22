import { PARTS } from "./rig/rig-config";

export interface Character {
  basePath: string;
  /** 部品 id ごとの差し替え画像。無い部品は basePath の絵を使う */
  partOverrides?: Record<string, string>;
}

export const NEPPCHAN: Character = {
  basePath: "/live2d/neppchan",
};

export const partSources = ({ basePath, partOverrides = {} }: Character) =>
  PARTS.filter((part) => part.visible).map(({ id, file }) => ({
    id,
    src: partOverrides[id] ?? `${basePath}/${file}`,
  }));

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
      partSources(character).map(
        async ({ id, src }) => [id, await loadImage(src)] as const,
      ),
    ),
  );
