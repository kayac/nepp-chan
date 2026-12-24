import { describe, expect, it } from "vitest";
import { splitWords, widthOf } from "./splitWords";

const LIMIT = 45;
const texts = (text: string, limit = LIMIT) =>
  splitWords(text, limit).map((piece) => piece.text);

describe("splitWords", () => {
  it.each([
    [
      "文の終わりで分ける",
      "そっか、残念。また来てね！待ってるよ",
      ["そっか、残念。", "また来てね！", "待ってるよ"],
    ],
    ["続く記号はまとめる", "えっ！？本当？", ["えっ！？", "本当？"]],
    ["絵文字は前の文に付ける", "やった！🎉次は？", ["やった！🎉", "次は？"]],
    [
      "肌の色や国旗の絵文字も割らない",
      "やった！👍🏻次は？🇯🇵",
      ["やった！👍🏻", "次は？🇯🇵"],
    ],
    [
      "かっこの中の終わりでは分けない",
      "「行こう！」って言ったよ。うん。",
      ["「行こう！」って言ったよ。", "うん。"],
    ],
    ["改行で分け、空の行は捨てる", "はい\n\n次だよ", ["はい\n", "次だよ"]],
    ["小数では分けない", "気温は3.5度だよ", ["気温は3.5度だよ"]],
    ["空なら無し", "  ", []],
  ])("%s", (_, text, expected) => {
    expect(texts(text)).toEqual(expected);
  });

  it("入りきらない文は、真ん中に近い読点で分ける", () => {
    const text =
      "音威子府村は森と川に囲まれた小さな村で、冬になると雪がたくさん積もって、あたり一面が真っ白になるんだよ。";
    expect(texts(text)).toEqual([
      "音威子府村は森と川に囲まれた小さな村で、",
      "冬になると雪がたくさん積もって、あたり一面が真っ白になるんだよ。",
    ]);
  });

  it("読点が無ければ、助詞の前ではなく文節の頭で分ける", () => {
    const text =
      "音威子府村の駅前の通りをまっすぐ進んで右に曲がると昔から続いている小さなお蕎麦屋さんの看板が見えてくるはずだよ。";
    expect(texts(text, 15)).toEqual([
      "音威子府村の",
      "駅前の通りをまっすぐ進んで",
      "右に曲がると昔から続いている",
      "小さなお蕎麦屋さんの",
      "看板が見えてくるはずだよ。",
    ]);
  });

  it("読点が文の頭にしか無ければ、そこではなく文節の頭で分ける", () => {
    const text = `ね、${"音威子府村の駅前で美味しいお蕎麦を食べた".repeat(3)}。`;
    expect(texts(text)).toEqual([
      "ね、音威子府村の駅前で美味しいお蕎麦を食べた音威子府村の駅前で",
      "美味しいお蕎麦を食べた音威子府村の駅前で美味しいお蕎麦を食べた。",
    ]);
  });

  it("ひらがなだけの文は、単語の境目で分ける", () => {
    const text =
      "あしたはともだちとゆきだるまをつくってからあたたかいおちゃをのむよ。";
    expect(texts(text, 18)).toEqual([
      "あしたはともだちとゆきだるまを",
      "つくってからあたたかい",
      "おちゃをのむよ。",
    ]);
  });

  const LONG_TEXTS = [
    "音威子府村の駅前の通りをまっすぐ進んで右に曲がると昔から続いている小さなお蕎麦屋さんの看板が見えてくるはずだよ。",
    `くわしくは https://example.com/${"a".repeat(80)} を見てね。`,
    "あ".repeat(100),
    "👨‍👩‍👧‍👦".repeat(30),
    "今日はね、ABC Cafe の WiFi が 24 時間使えるって聞いたから、パソコンを持って行ってみようかなと思っているんだけど、どうかな？",
  ];

  it.each(
    LONG_TEXTS.flatMap((text) =>
      [45, 30, 15, 7].map((limit) => [limit, text] as const),
    ),
  )("%d 文字に収め、つなぐと元に戻る: %s", (limit, text) => {
    const pieces = splitWords(text, limit);
    expect(pieces.map((piece) => piece.text).join("")).toBe(text);
    for (const { start, text: part } of pieces) {
      expect(text.startsWith(part, start)).toBe(true);
      expect(widthOf(part.trim())).toBeLessThanOrEqual(limit);
      expect(part).not.toMatch(/^[、。！？]/);
    }
  });

  it("英大文字は、小文字や数字より広く見積もる", () => {
    expect(widthOf("WIFI")).toBeGreaterThan(widthOf("wifi"));
    expect(widthOf("WIFI")).toBeGreaterThan(widthOf("2026"));
    expect(widthOf("WIFI")).toBeLessThan(widthOf("ワイファ"));
  });

  it("入る幅が 0 でも、止まらずに終わる", () => {
    expect(texts("あいう", 0)).toEqual(["あ", "い", "う"]);
  });
});
