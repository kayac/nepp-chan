import { ENVIRONMENTS } from "@nepp-chan/shared/constants/environments";
import { describe, expect, it } from "vitest";
import { isNewyearGreeting, newyearContext } from "./openingContext";

const { dev, prd } = ENVIRONMENTS;

describe("isNewyearGreeting", () => {
  it.each([
    "もしもし、こんにちは。 あけましておめでとうございます！今年もよろしくお願いします。",
    "あけまして、おめでとう！",
    "新年明けましておめでとうございます",
    "新年おめでとう！",
    "今年もよろしくね",
    "ことしもどうぞよろしく",
    "本年もよろしくお願いいたします",
    "あけおめ！",
    "Happy New Year!",
  ])("「%s」は、新年のあいさつ", (reply) => {
    expect(isNewyearGreeting(reply)).toBe(true);
  });

  it.each([
    "もしもし、ねっぷちゃんだよ。どうしたの？",
    "役場のお正月休み、調べてみるね",
    "今年の予定を調べてみるね",
    "今年もスキー場が開くよ",
    "新年会の案内は見つからなかったよ",
    "年が明けましてから、役場が開くよ",
    "二十歳を祝う会、おめでとう！",
    "よいお年をね",
    "これからもよろしくね",
  ])("「%s」は、新年のあいさつではない", (reply) => {
    expect(isNewyearGreeting(reply)).toBe(false);
  });
});

describe("newyearContext", () => {
  it.each([
    ["2027-01-01T00:00:00+09:00", prd],
    ["2027-01-07T23:59:59+09:00", prd],
    ["2027-01-07T23:59:59+09:00", dev],
    ["2026-12-26T12:00:00+09:00", dev],
  ])(
    "%s の %o では、新年のあいさつを頼む文と、済んだと伝える文を返す",
    (now, environment) => {
      const context = newyearContext(new Date(now), environment);
      expect(context?.onConnect).toContain("お正月");
      expect(context?.onConnect).toContain("あけましておめでとうございます");
      expect(context?.onConnect).toContain("お話しできるようになった");
      expect(context?.afterGreeting).toContain("済んだ");
    },
  );

  it.each([
    ["2026-12-31T23:59:59+09:00", prd],
    ["2027-01-08T00:00:00+09:00", prd],
    ["2027-01-08T00:00:00+09:00", dev],
  ])("%s の %o では、何も返さない", (now, environment) => {
    expect(newyearContext(new Date(now), environment)).toBeUndefined();
  });
});
