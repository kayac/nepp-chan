import { afterEach, describe, expect, it, vi } from "vitest";
import { lipProfiles } from "./mouth-rig";

const partWith = (
  at: { x: number; y: number },
  rows: number[],
  { width = 2, height = 6 } = {},
) => ({ at, rows, image: { width, height } });

const readable = (...parts: ReturnType<typeof partWith>[]) => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => {
    let drawn = parts[0];
    return {
      drawImage: (image: unknown) => {
        drawn = parts.find((part) => part.image === image) ?? drawn;
      },
      getImageData: (_x: number, _y: number, width: number, height: number) => {
        const data = new Uint8ClampedArray(width * height * 4);
        for (const row of drawn.rows)
          for (let x = 0; x < width; x++) data[(row * width + x) * 4 + 3] = 255;
        return { data, width, height };
      },
    } as never;
  });
};

afterEach(() => vi.restoreAllMocks());

describe("lipProfiles", () => {
  it("切り詰めた絵から、上唇の線のまん中と下唇の下端を、全面の座標で返す", () => {
    const upper = partWith({ x: 330, y: 358 }, [1, 2, 3]);
    const lower = partWith({ x: 330, y: 380 }, [0, 4]);
    readable(upper, lower);

    expect(lipProfiles(upper, lower)).toEqual([
      [330, 360, 384],
      [331, 360, 384],
    ]);
  });

  it("上唇と下唇の両方がある列だけを返す", () => {
    const upper = partWith({ x: 330, y: 358 }, [2]);
    const lower = partWith({ x: 331, y: 380 }, [2]);
    readable(upper, lower);

    expect(lipProfiles(upper, lower)).toEqual([[331, 360, 382]]);
  });
});
