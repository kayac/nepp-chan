import { readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadPartImages, NEPPCHAN, partSources } from "./character";

const srcOf = (character: Parameters<typeof partSources>[0], partId: string) =>
  partSources(character).find(({ id }) => id === partId)?.src;

describe("partSources", () => {
  it("差し替えが無ければ基本の絵を使う", () => {
    expect(srcOf(NEPPCHAN, "beret")).toBe("/live2d/neppchan/beret.png");
  });

  it("差し替えた部品だけが変わり、ほかは基本の絵のまま", () => {
    const costume = {
      ...NEPPCHAN,
      partOverrides: { beret: "/live2d/costume/hat.png" },
    };
    expect(srcOf(costume, "beret")).toBe("/live2d/costume/hat.png");
    expect(srcOf(costume, "scarf_collar")).toBe(
      "/live2d/neppchan/scarf_collar.png",
    );
  });

  it("既定で描かれない部品は読み込まない", () => {
    expect(srcOf(NEPPCHAN, "hair_front")).toBeUndefined();
  });

  it("置いてある画像と読み込む画像が、過不足なくそろっている", () => {
    const placed = readdirSync(`public${NEPPCHAN.basePath}`).map(
      (file) => `${NEPPCHAN.basePath}/${file}`,
    );
    const loaded = partSources(NEPPCHAN).map(({ src }) => src);
    expect(loaded.toSorted()).toEqual(placed.toSorted());
  });
});

describe("loadPartImages", () => {
  let failing = "";

  beforeEach(() => {
    failing = "";
    vi.stubGlobal(
      "Image",
      class {
        onload?: () => void;
        onerror?: () => void;
        #src = "";
        get src() {
          return this.#src;
        }
        set src(value: string) {
          this.#src = value;
          queueMicrotask(() =>
            value === failing ? this.onerror?.() : this.onload?.(),
          );
        }
      },
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  it("部品 id をキーに画像を返す", async () => {
    const images = await loadPartImages(NEPPCHAN);
    expect(Object.keys(images)).toHaveLength(partSources(NEPPCHAN).length);
    expect(images.beret.src).toBe("/live2d/neppchan/beret.png");
  });

  it("1 枚でも読めなければ、その画像を示して失敗する", async () => {
    failing = "/live2d/neppchan/beret.png";
    await expect(loadPartImages(NEPPCHAN)).rejects.toThrow(failing);
  });
});
