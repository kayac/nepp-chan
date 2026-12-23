import { afterEach, describe, expect, it, vi } from "vitest";
import { drawTrimmedInPlace, placeTrimmed, toFullFrame } from "./trimmedParts";

const trimmedImage = (width: number, height: number) =>
  ({ naturalWidth: width, naturalHeight: height }) as HTMLImageElement;

const hookedContext = () => {
  const drawImage = vi.fn();
  const ctx = { drawImage } as unknown as CanvasRenderingContext2D;
  drawTrimmedInPlace(ctx);
  return { ctx, drawImage };
};

describe("drawTrimmedInPlace", () => {
  it("位置を登録していない絵は、渡された引数のまま描く", () => {
    const { ctx, drawImage } = hookedContext();
    const image = trimmedImage(1024, 1024);

    ctx.drawImage(image, 0, 10, 1024, 20, 5, 10, 1024, 20);

    expect(drawImage).toHaveBeenCalledWith(
      image,
      0,
      10,
      1024,
      20,
      5,
      10,
      1024,
      20,
    );
  });

  it("同じ context に 2 回かけても、ずらすのは 1 回分だけ", () => {
    const { ctx, drawImage } = hookedContext();
    drawTrimmedInPlace(ctx);
    const image = placeTrimmed(trimmedImage(80, 16), { x: 330, y: 358 });

    ctx.drawImage(image, 0, 0);

    expect(drawImage).toHaveBeenCalledWith(image, 330, 358);
  });

  it("切り詰めた絵を位置だけで描くと、切り詰める前と同じ所に描く", () => {
    const { ctx, drawImage } = hookedContext();
    const image = placeTrimmed(trimmedImage(80, 16), { x: 330, y: 358 });

    ctx.drawImage(image, -12, 4);

    expect(drawImage).toHaveBeenCalledWith(image, 318, 362);
  });

  it("大きさを指定して描くと、全面を指定の大きさに縮めたときの位置と大きさで描く", () => {
    const { ctx, drawImage } = hookedContext();
    const image = placeTrimmed(trimmedImage(80, 16), { x: 330, y: 358 });

    ctx.drawImage(image, 10, 20, 512, 512);

    expect(drawImage).toHaveBeenCalledWith(
      image,
      0,
      0,
      80,
      16,
      175,
      199,
      40,
      8,
    );
  });

  describe("切り出す範囲を指定して描くとき", () => {
    const image = placeTrimmed(trimmedImage(100, 200), { x: 500, y: 300 });

    it("範囲が切り詰めた絵に収まれば、切り詰めた絵の中の同じ範囲を同じ所に描く", () => {
      const { ctx, drawImage } = hookedContext();

      ctx.drawImage(image, 520, 310, 30, 40, 7, 8, 30, 40);

      expect(drawImage).toHaveBeenCalledWith(
        image,
        20,
        10,
        30,
        40,
        7,
        8,
        30,
        40,
      );
    });

    it("範囲が切り詰めた絵からはみ出す分は、切り出す範囲と描く範囲の両方から削る", () => {
      const { ctx, drawImage } = hookedContext();

      ctx.drawImage(image, 0, 450, 1024, 10.5, 0, 450, 1024, 10.5);

      expect(drawImage).toHaveBeenCalledWith(
        image,
        0,
        150,
        100,
        10.5,
        500,
        450,
        100,
        10.5,
      );
    });

    it("縦の範囲が上下にはみ出しても、残った分を拡大率を保って描く", () => {
      const { ctx, drawImage } = hookedContext();

      ctx.drawImage(image, 510, 250, 20, 300, 0, 0, 40, 150);

      expect(drawImage).toHaveBeenCalledWith(
        image,
        10,
        0,
        20,
        200,
        0,
        25,
        40,
        100,
      );
    });

    it("範囲が切り詰めた絵と重ならなければ、何も描かない", () => {
      const { ctx, drawImage } = hookedContext();

      ctx.drawImage(image, 0, 0, 1024, 300, 0, 0, 1024, 300);
      ctx.drawImage(image, 600, 0, 50, 1024, 600, 0, 50, 1024);

      expect(drawImage).not.toHaveBeenCalled();
    });
  });
});

describe("toFullFrame", () => {
  const canvasDraws = () => {
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      drawImage,
    } as never);
    return drawImage;
  };

  afterEach(() => vi.restoreAllMocks());

  it("切り詰めた絵を、全面の大きさの canvas の元の位置へ描き戻す", () => {
    const drawImage = canvasDraws();
    const image = placeTrimmed(trimmedImage(80, 16), { x: 330, y: 358 });

    const full = toFullFrame(image);

    expect(full).toMatchObject({
      width: 1024,
      height: 1024,
      naturalWidth: 1024,
      naturalHeight: 1024,
    });
    expect(drawImage).toHaveBeenCalledWith(image, 330, 358);
  });

  it("位置を登録していない絵は、全面の大きさの canvas の原点に描く", () => {
    const drawImage = canvasDraws();
    const image = trimmedImage(1024, 1024);

    expect(toFullFrame(image)).toMatchObject({ width: 1024, height: 1024 });
    expect(drawImage).toHaveBeenCalledWith(image, 0, 0);
  });
});
