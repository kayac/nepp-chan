import { HttpResponse, http } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "~/test/msw-server";
import { fetchEmotion, fetchSignedUrl } from "./api";

const API = "http://localhost:8787";

describe("fetchSignedUrl", () => {
  it("signedUrl を返す", async () => {
    server.use(
      http.post(`${API}/elevenlabs/voice/signed-url`, () =>
        HttpResponse.json({ signedUrl: "wss://el/x" }),
      ),
    );
    await expect(fetchSignedUrl()).resolves.toBe("wss://el/x");
  });

  it("非 200 なら throw する", async () => {
    server.use(
      http.post(`${API}/elevenlabs/voice/signed-url`, () =>
        HttpResponse.json({ error: "boom" }, { status: 500 }),
      ),
    );
    await expect(fetchSignedUrl()).rejects.toThrow();
  });

  it.each([401, 403])(
    "%i なら管理者ログインを促すメッセージで throw する",
    async (status) => {
      server.use(
        http.post(`${API}/elevenlabs/voice/signed-url`, () =>
          HttpResponse.json(
            { error: { code: status, message: "認証が必要です" } },
            { status },
          ),
        ),
      );
      await expect(fetchSignedUrl()).rejects.toThrow(
        "管理者ログインが必要です",
      );
    },
  );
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

  it.each([401, 403])("%i なら管理者ログインを促す", async (status) => {
    server.use(
      http.post(EMOTION_URL, () =>
        HttpResponse.json(
          { error: { code: status, message: "認証が必要です" } },
          { status },
        ),
      ),
    );
    await expect(judge()).rejects.toThrow("管理者ログインが必要です");
  });

  it("server の失敗は throw する", async () => {
    server.use(
      http.post(EMOTION_URL, () =>
        HttpResponse.json({ error: "x" }, { status: 500 }),
      ),
    );
    await expect(judge()).rejects.toThrow();
  });
});
