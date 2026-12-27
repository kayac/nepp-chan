import { readdirSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  type Character,
  loadParts,
  NEPPCHAN,
  NEPPCHAN_NEWYEAR,
  partSources,
} from "./character";

const srcOf = (character: Parameters<typeof partSources>[0], partId: string) =>
  partSources(character).find(({ id }) => id === partId)?.src;

describe("partSources", () => {
  it("差し替えが無ければ基本の絵を使う", () => {
    expect(srcOf(NEPPCHAN, "beret")).toBe("/live2d/neppchan/beret.webp");
  });

  it("差し替えた部品だけが変わり、ほかは基本の絵のまま", () => {
    const costume = {
      ...NEPPCHAN,
      partOverrides: { beret: "/live2d/costume/hat.png" },
    };
    expect(srcOf(costume, "beret")).toBe("/live2d/costume/hat.png");
    expect(srcOf(costume, "scarf_collar")).toBe(
      "/live2d/neppchan/scarf_collar.webp",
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

  describe("年賀の着物", () => {
    const { kimono } = NEPPCHAN_NEWYEAR;
    const loaded = partSources(NEPPCHAN_NEWYEAR);

    it("着替えた部品は年賀の絵、顔や髪はふだんの絵を使う", () => {
      expect(srcOf(NEPPCHAN_NEWYEAR, "beret")).toBe(
        "/live2d/neppchan-newyear/beret.webp",
      );
      expect(srcOf(NEPPCHAN_NEWYEAR, "face_base")).toBe(
        "/live2d/neppchan/face_base.webp",
      );
      expect(srcOf(NEPPCHAN_NEWYEAR, "bow")).toBe(
        "/live2d/neppchan-newyear/bow.webp",
      );
    });

    it("置いてある年賀の画像を、位置を添えて過不足なく読み込む", () => {
      const placed = readdirSync(`public${kimono?.basePath}`).map(
        (file) => `${kimono?.basePath}/${file}`,
      );
      const worn = loaded.filter(({ src }) =>
        src.startsWith(`${kimono?.basePath}/`),
      );
      expect(worn.map(({ src }) => src).toSorted()).toEqual(placed.toSorted());
      expect(worn.every(({ at }) => at)).toBe(true);
    });

    it("ふだんのねっぷちゃんは、着物の部品を読み込まない", () => {
      expect(srcOf(NEPPCHAN, "bow")).toBeUndefined();
    });
  });

  describe("切り詰めた画像の位置", () => {
    const trimmed: Character = {
      basePath: "/live2d/neppchan",
      trimOffsets: { "beret.webp": { x: 262, y: 0 } },
    };
    const atOf = (character: Character, partId: string) =>
      partSources(character).find(({ id }) => id === partId)?.at;

    it("一覧に位置がある画像には、その位置を添える", () => {
      expect(atOf(trimmed, "beret")).toEqual({ x: 262, y: 0 });
    });

    it("一覧に位置が無い画像には、位置を添えない", () => {
      expect(atOf(trimmed, "scarf_collar")).toBeUndefined();
    });

    it("差し替えた部品には、基本の絵の位置を添えない", () => {
      const costume = {
        ...trimmed,
        partOverrides: { beret: "/live2d/costume/hat.png" },
      };
      expect(atOf(costume, "beret")).toBeUndefined();
    });
  });
});

describe("loadParts", () => {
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

  it("部品 id をキーに、画像と切り詰めた位置を返す", async () => {
    const parts = await loadParts({
      basePath: "/live2d/neppchan",
      trimOffsets: { "beret.webp": { x: 262, y: 0 } },
    });
    expect(Object.keys(parts)).toHaveLength(partSources(NEPPCHAN).length);
    expect(parts.beret.image.src).toBe("/live2d/neppchan/beret.webp");
    expect(parts.beret.at).toEqual({ x: 262, y: 0 });
    expect(parts.scarf_collar.at).toEqual({ x: 0, y: 0 });
  });

  it("1 枚でも読めなければ、その画像を示して失敗する", async () => {
    failing = "/live2d/neppchan/beret.webp";
    await expect(loadParts(NEPPCHAN)).rejects.toThrow(failing);
  });
});
