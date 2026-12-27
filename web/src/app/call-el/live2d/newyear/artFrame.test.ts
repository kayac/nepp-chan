import { describe, expect, it } from "vitest";
import { CIRCLE_IN_CANVAS, popOutClipPath } from "../screen/stageLayout";
import { ART, ART_STYLE, frontArtClipPath, reachOf } from "./artFrame";

const share = (percent: string) => Number.parseFloat(percent) / 100;
const windowWidth = ART.width / share(ART_STYLE.width);
const windowLeft = -share(ART_STYLE.left) * windowWidth;
const windowTop = -share(ART_STYLE.top) * windowWidth;

describe("frontArtClipPath", () => {
  it.each([
    [0.15, 0.955],
    [0.3, 1],
  ])("手前の紐は、人物の切り口と同じ高さから始まる（%f、%f）", (until, rim) => {
    const [, , shoulder] = [
      ...popOutClipPath(until, rim).matchAll(/% ([\d.]+%)/g),
    ].map(([, y]) => share(y));
    const personFrom =
      (shoulder - share(CIRCLE_IN_CANVAS.top)) / share(CIRCLE_IN_CANVAS.height);
    const artFrom = share(frontArtClipPath(until, rim).replace("inset(", ""));
    const ribbonFrom = (artFrom * ART.height - windowTop) / windowWidth;
    expect(ribbonFrom).toBeCloseTo(personFrom, 3);
  });
});

const windowInArt = (artLeft: number, scale = 1) => {
  const left = artLeft + windowLeft * scale;
  return { left, right: left + windowWidth * scale };
};

describe("reachOf", () => {
  it("絵と画面の幅が同じなら、紐を伸ばさない", () => {
    const { left, right } = reachOf(windowInArt(0), {
      left: 0,
      right: ART.width,
    });
    expect(left).toBeCloseTo(0, 1);
    expect(right).toBeCloseTo(0, 1);
  });

  it("絵の左右の余りを、別々に伸ばす", () => {
    const { left, right } = reachOf(windowInArt(300), {
      left: 0,
      right: 300 + ART.width + 120,
    });
    expect(left).toBeCloseTo(300, 1);
    expect(right).toBeCloseTo(120, 1);
  });

  it("絵を半分の大きさで出しているときは、絵の寸法で 2 倍伸ばす", () => {
    const { left } = reachOf(windowInArt(100, 0.5), { left: 0, right: 1000 });
    expect(left).toBeCloseTo(200, 1);
  });

  it("絵が画面からはみ出すときは、縮めない", () => {
    expect(
      reachOf(windowInArt(-10), { left: 0, right: ART.width - 20 }),
    ).toEqual({ left: 0, right: 0 });
  });

  it("大きさが決まる前は、伸ばさない", () => {
    expect(reachOf({ left: 0, right: 0 }, { left: 0, right: 390 })).toEqual({
      left: 0,
      right: 0,
    });
  });
});
