import { ENVIRONMENTS } from "@nepp-chan/shared/constants/environments";
import { ENVIRONMENT } from "~/constants/environment";

const SEASON_STARTS_AT = new Date("2027-01-01T00:00:00+09:00");
const SEASON_ENDS_AT = new Date("2027-01-08T00:00:00+09:00");

const GREETING_REQUEST = [
  "今日は2027年のお正月。",
  "相手の最初のひと言に返すとき、返事の頭に一度だけ「あけましておめでとうございます！今年もよろしくお願いします。ねっぷちゃん、お話しできるようになったんだ」と添える。",
  "敬語はこのあいさつだけで、あとはいつもの話し方に戻る。",
  "相手に用件があれば、それ以上お正月の話は足さずに答える。",
  "お正月の行事や、店・役場の休みは、いつもどおり research で調べてから言う。",
  "相手が喪中・病気・災害の話をしたら、お祝いの言葉もお正月の話題も出さずに寄り添い、災害や急病では安全の案内を先にする。",
].join("");

const GREETING_DONE =
  "新年のあいさつは、もう済んだ。この通話ではくり返さない。ほかの決まりは、はじめに伝えたとおり。";

const GREETING_PHRASES = [
  /[あ明]けまして.{0,2}おめでと/,
  /あけおめ/,
  /新年.{0,2}おめでと/,
  /(今年|ことし|本年)も.{0,4}よろしく/,
  /happy new year/i,
];

export const isNewyearGreeting = (reply: string) =>
  GREETING_PHRASES.some((phrase) => phrase.test(reply));

const NEWYEAR_CONTEXT = {
  onConnect: GREETING_REQUEST,
  isGreeting: isNewyearGreeting,
  afterGreeting: GREETING_DONE,
};

export const newyearContext = (now = new Date(), environment = ENVIRONMENT) => {
  const canRehearse = environment !== ENVIRONMENTS.prd;
  const isSeason =
    now < SEASON_ENDS_AT && (canRehearse || now >= SEASON_STARTS_AT);
  return isSeason ? NEWYEAR_CONTEXT : undefined;
};
