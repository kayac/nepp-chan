import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it } from "vitest";
import { server } from "~/test/msw-server";
import { fetchEmotion, fetchSignedUrl } from "./api";

const API = "http://localhost:8787";

beforeEach(() => {
  localStorage.clear();
  server.use(
    http.post(`${API}/auth/anonymous-session`, () =>
      HttpResponse.json({ token: "anonymous-token", resourceId: "res-1" }),
    ),
  );
});

describe("fetchSignedUrl", () => {
  const SIGNED_URL = `${API}/elevenlabs/voice/signed-url`;
  const answerTo = (accepted: string) =>
    http.post(SIGNED_URL, ({ request }) =>
      request.headers.get("Authorization") === `Bearer ${accepted}`
        ? HttpResponse.json({ signedUrl: "wss://el/x" })
        : HttpResponse.json(
            { error: { code: 401, message: "認証が必要です" } },
            { status: 401 },
          ),
    );

  it("はじめて来た人にも、匿名セッションを取って signedUrl を返す", async () => {
    server.use(answerTo("anonymous-token"));
    await expect(fetchSignedUrl()).resolves.toBe("wss://el/x");
  });

  it.each([
    ["newyear", { theme: "newyear" }],
    [undefined, {}],
  ])("画面のテーマ %s を server に伝える", async (theme, body) => {
    let sent: unknown;
    server.use(
      http.post(SIGNED_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ signedUrl: "wss://el/x" });
      }),
    );
    await fetchSignedUrl(theme);
    expect(sent).toEqual(body);
  });

  it("失敗したら、server の説明で throw する", async () => {
    server.use(
      http.post(SIGNED_URL, () =>
        HttpResponse.json(
          { error: { code: 429, message: "混み合っています" } },
          { status: 429 },
        ),
      ),
    );
    await expect(fetchSignedUrl()).rejects.toThrow("混み合っています");
  });
});

const EMOTION_URL = `${API}/elevenlabs/voice/emotion`;
const judge = () =>
  fetchEmotion({ caller: "ふざけんな" }, new AbortController().signal);

describe("fetchEmotion", () => {
  it.each(["joy", null])("文を送り、判定の結果 %s を返す", async (emotion) => {
    let sent: unknown;
    server.use(
      http.post(EMOTION_URL, async ({ request }) => {
        sent = await request.json();
        return HttpResponse.json({ emotion });
      }),
    );
    expect(await judge()).toBe(emotion);
    expect(sent).toEqual({ caller: "ふざけんな" });
  });
});
