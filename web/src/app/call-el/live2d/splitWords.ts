interface Piece {
  /** 元のことばの何文字目から始まるか */
  start: number;
  text: string;
}

// 閉じかっこが続く「！」などは、かっこの中の終わりなので、文の終わりにしない
const SENTENCE =
  /.*?(?:[。！？!?♪]+(?![」』）)。！？!?♪])(?:[\s…〜☆★]|\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u{FE0F}|\u{200D})*|\n|$)/gsu;
const NO_LINE_START =
  /^[、。，．！？!?…ー〜」』）)ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;
// 漢字やカタカナに替わる所か、空白のあと。助詞の前で切らないための目安
const PHRASE_START =
  /(?<=\p{Script=Hiragana})(?=[^\p{Script=Hiragana}\s])|(?<=\s)(?=\S)/gu;
const WIDTHS: [RegExp, number][] = [
  [/[A-Z@%&]/, 0.8],
  [/[\u0020-\u007E\uFF61-\uFF9F]/, 0.6],
];
/** これより短い切れ端は、読点があっても切り出さない */
const SHORTEST_PART = 0.25;

const words = new Intl.Segmenter("ja", { granularity: "word" });
const letters = new Intl.Segmenter("ja", { granularity: "grapheme" });

/** 全角 1 文字を 1 とした幅 */
export const widthOf = (text: string) =>
  [...text].reduce(
    (sum, letter) =>
      sum + (WIDTHS.find(([kind]) => kind.test(letter))?.[1] ?? 1),
    0,
  );

const startsOf = (segmenter: Intl.Segmenter, text: string) =>
  Array.from(segmenter.segment(text), ({ index }) => index).filter(
    (index) => index > 0 && !NO_LINE_START.test(text.slice(index)),
  );

const cutPoint = (text: string, limit: number) => {
  const width = widthOf(text);
  const target = width / Math.ceil(width / limit);
  const nearest = (points: number[], shortest = 0) =>
    points
      .map((point) => ({ point, width: widthOf(text.slice(0, point)) }))
      .filter(({ width }) => width >= shortest && width <= limit)
      .sort(
        (a, b) => Math.abs(a.width - target) - Math.abs(b.width - target),
      )[0]?.point;
  const commas = Array.from(text.matchAll(/[、，]/g), ({ index }) => index + 1);
  const wordStarts = startsOf(words, text);
  const phrases = Array.from(text.matchAll(PHRASE_START), ({ index }) => index);
  const [firstLetter] = letters.segment(text);
  return (
    nearest(commas, limit * SHORTEST_PART) ??
    nearest(
      wordStarts.filter((start) => phrases.includes(start)),
      limit * SHORTEST_PART,
    ) ??
    nearest(wordStarts) ??
    nearest(startsOf(letters, text)) ??
    firstLetter.segment.length
  );
};

const splitLong = ({ start, text }: Piece, limit: number): Piece[] => {
  if (widthOf(text.trim()) <= limit) return [{ start, text }];
  const cut = cutPoint(text, limit);
  if (cut >= text.length) return [{ start, text }];
  return [
    { start, text: text.slice(0, cut) },
    ...splitLong({ start: start + cut, text: text.slice(cut) }, limit),
  ];
};

/** 1 文ずつに分ける。limit（全角の文字数）に入らない文は、読点、文節の頭、単語の境目、文字の順で切れ目を探す */
export const splitWords = (text: string, limit: number) =>
  Array.from(text.matchAll(SENTENCE), (match) => ({
    start: match.index,
    text: match[0],
  }))
    .filter((sentence) => sentence.text.trim())
    .flatMap((sentence) => splitLong(sentence, limit));
