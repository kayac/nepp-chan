import { OpenAPIHono } from "@hono/zod-openapi";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("~/repository/admin-session-repository", () => ({
  adminSessionRepository: { findValid: vi.fn() },
}));
vi.mock("~/repository/admin-user-repository", () => ({
  adminUserRepository: { findById: vi.fn() },
}));
vi.mock("~/services/auth/anonymous-session", () => ({
  verifyAnonymousToken: vi.fn(),
}));
const { runResearchMock, handlePostCallEventMock, judgeEmotionMock } =
  vi.hoisted(() => ({
    runResearchMock: vi.fn(),
    handlePostCallEventMock: vi.fn(),
    judgeEmotionMock: vi.fn(),
  }));
vi.mock("~/services/voice/elevenlabs/emotion", () => ({
  judgeEmotion: judgeEmotionMock,
}));
vi.mock("~/services/voice/elevenlabs/research", () => ({
  runResearch: runResearchMock,
}));
vi.mock("~/services/voice/elevenlabs/post-call", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("~/services/voice/elevenlabs/post-call")
  >()),
  handlePostCallEvent: handlePostCallEventMock,
}));

const { adminSessionRepository } = await import(
  "~/repository/admin-session-repository"
);
const { adminUserRepository } = await import(
  "~/repository/admin-user-repository"
);
const { verifyAnonymousToken } = await import(
  "~/services/auth/anonymous-session"
);
const { hmacSha256Hex } = await import("~/lib/crypto");
const { elevenlabsVoiceRoutes } = await import("./voice");
const { withResolvePrincipal } = await import("~/__tests__/helpers/test-app");

const parent = new OpenAPIHono<{ Bindings: CloudflareBindings }>();
parent.route("/elevenlabs/voice", elevenlabsVoiceRoutes);
const app = await withResolvePrincipal(parent);

const limitMock = vi.fn();
const emotionLimitMock = vi.fn();
const env = {
  DB: {} as D1Database,
  ELEVENLABS_SIGNED_URL_RATE_LIMITER: { limit: limitMock },
  ELEVENLABS_EMOTION_RATE_LIMITER: { limit: emotionLimitMock },
  WEB_URL: "https://web.example.com",
  RESOURCE_ID_HASH_SECRET: "resource-secret",
  ELEVENLABS_API_KEY: "xi-key",
  ELEVENLABS_AGENT_ID: "agent_1",
  ELEVENLABS_TOOL_SECRET: "tool-secret",
  ELEVENLABS_WEBHOOK_SECRET: "webhook-secret",
} as unknown as CloudflareBindings;

const BASE = "http://api.example.com/elevenlabs/voice";
const ADMIN_TOKEN = "a".repeat(64);
const ANONYMOUS_TOKEN = "anonymous.jwt.token";

const useAdminAuth = () => {
  vi.mocked(adminSessionRepository.findValid).mockResolvedValue({
    token: ADMIN_TOKEN,
    userId: "u-1",
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
    createdAt: "2025-01-01T00:00:00Z",
  });
  vi.mocked(adminUserRepository.findById).mockResolvedValue({
    id: "u-1",
    username: "staff01",
    name: "スタッフ",
    role: "staff",
    passwordHash: "hash",
    createdAt: "2025-01-01T00:00:00Z",
    updatedAt: null,
  });
};

beforeEach(() => {
  vi.mocked(adminSessionRepository.findValid).mockReset();
  vi.mocked(adminUserRepository.findById).mockReset();
  runResearchMock.mockReset();
  handlePostCallEventMock.mockReset();
  judgeEmotionMock.mockReset();
  vi.mocked(verifyAnonymousToken).mockReset();
  limitMock.mockReset();
  limitMock.mockResolvedValue({ success: true });
  emotionLimitMock.mockReset();
  emotionLimitMock.mockResolvedValue({ success: true });
  vi.unstubAllGlobals();
});

describe("POST /elevenlabs/voice/signed-url", () => {
  const stubSignedUrlFetch = () => {
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response(JSON.stringify({ signed_url: "wss://el/x" }), {
          status: 200,
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    return fetchMock;
  };
  const postAsAnonymous = (
    headers: Record<string, string> = {},
    requestEnv = env,
  ) => {
    vi.mocked(verifyAnonymousToken).mockResolvedValue("anon-resource");
    return app.request(
      `${BASE}/signed-url`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${ANONYMOUS_TOKEN}`, ...headers },
      },
      requestEnv,
    );
  };

  it("匿名セッションにも signed URL を返す", async () => {
    stubSignedUrlFetch();
    const res = await postAsAnonymous();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedUrl: "wss://el/x" });
  });

  it("回数制限は WEB_URL と接続元 IP の組で数え、同じ IP でも WEB_URL が違えば別に数える", async () => {
    stubSignedUrlFetch();
    const sameIp = { "cf-connecting-ip": "203.0.113.7" };
    await postAsAnonymous(sameIp);
    await postAsAnonymous(sameIp, {
      ...env,
      WEB_URL: "https://demo.example.com",
    } as unknown as CloudflareBindings);
    expect(limitMock.mock.calls).toEqual([
      [{ key: "https://web.example.com:203.0.113.7" }],
      [{ key: "https://demo.example.com:203.0.113.7" }],
    ]);
  });

  it("回数制限を超えたら 429 を返し、ElevenLabs に問い合わせない", async () => {
    const fetchMock = stubSignedUrlFetch();
    limitMock.mockResolvedValue({ success: false });
    const res = await postAsAnonymous({ "cf-connecting-ip": "203.0.113.7" });
    expect(res.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("未認証は 401", async () => {
    const res = await app.request(
      `${BASE}/signed-url`,
      { method: "POST" },
      env,
    );
    expect(res.status).toBe(401);
  });

  it("管理者には ElevenLabs から取得した signed URL を返す", async () => {
    useAdminAuth();
    const fetchMock = stubSignedUrlFetch();
    const res = await app.request(
      `${BASE}/signed-url`,
      { method: "POST", headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } },
      env,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ signedUrl: "wss://el/x" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toContain("agent_id=agent_1");
    expect(init.headers["xi-api-key"]).toBe("xi-key");
  });

  it.each([
    ["newyear", "agent_newyear"],
    ["summer", "agent_1"],
  ])("theme が %s なら %s の設定で話す", async (theme, agentId) => {
    vi.mocked(verifyAnonymousToken).mockResolvedValue("anon-resource");
    const fetchMock = stubSignedUrlFetch();
    vi.setSystemTime("2027-01-03T12:00:00+09:00");
    const res = await app.request(
      `${BASE}/signed-url`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${ANONYMOUS_TOKEN}`,
        },
        body: JSON.stringify({ theme }),
      },
      { ...env, ELEVENLABS_NEWYEAR_AGENT_ID: "agent_newyear" },
    );
    vi.useRealTimers();
    expect(res.status).toBe(200);
    const [url] = fetchMock.mock.calls[0];
    expect(url.searchParams.get("agent_id")).toBe(agentId);
  });

  it("ElevenLabs が失敗したら 500", async () => {
    useAdminAuth();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("nope", { status: 401 })),
    );
    const res = await app.request(
      `${BASE}/signed-url`,
      { method: "POST", headers: { Authorization: `Bearer ${ADMIN_TOKEN}` } },
      env,
    );
    expect(res.status).toBe(500);
  });
});

describe("POST /elevenlabs/voice/research", () => {
  const post = (secret: string | undefined, body: unknown) =>
    app.request(
      `${BASE}/research`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(secret ? { "x-nepp-tool-secret": secret } : {}),
        },
        body: JSON.stringify(body),
      },
      env,
    );

  it("ツール secret が無い・違うなら 401 で調べ物を始めない", async () => {
    const body = { question: "q" };
    expect((await post(undefined, body)).status).toBe(401);
    expect((await post("wrong", body)).status).toBe(401);
    expect(runResearchMock).not.toHaveBeenCalled();
  });

  it("question と aspects を渡して answer を返す", async () => {
    runResearchMock.mockResolvedValue("8時だよ");
    const aspects = [{ topic: "バスの時刻", queries: ["地域バス 時刻表"] }];
    const res = await post("tool-secret", { question: "バスの時間", aspects });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ answer: "8時だよ" });
    expect(runResearchMock).toHaveBeenCalledWith(
      expect.objectContaining({ question: "バスの時間", aspects }),
    );
  });

  it("旧ツール定義の source は無視して question だけで調べる", async () => {
    runResearchMock.mockResolvedValue("8時だよ");
    const res = await post("tool-secret", {
      question: "バスの時間",
      source: "knowledge",
    });
    expect(res.status).toBe(200);
    expect(runResearchMock).toHaveBeenCalledWith(
      expect.objectContaining({ question: "バスの時間", aspects: undefined }),
    );
  });
});

describe("POST /elevenlabs/voice/post-call", () => {
  const payload = JSON.stringify({
    type: "post_call_transcription",
    event_timestamp: 1,
    data: { conversation_id: "conv_1", transcript: [] },
  });
  const signed = async (body: string, secret = "webhook-secret") => {
    const t = Math.floor(Date.now() / 1000);
    return `t=${t},v0=${await hmacSha256Hex(`${t}.${body}`, secret)}`;
  };
  const post = (body: string, signature?: string) =>
    app.request(
      `${BASE}/post-call`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          ...(signature ? { "elevenlabs-signature": signature } : {}),
        },
        body,
      },
      env,
    );

  it("署名が無い・不正なら 401 で保存しない", async () => {
    expect((await post(payload)).status).toBe(401);
    expect((await post(payload, await signed(payload, "other"))).status).toBe(
      401,
    );
    expect(handlePostCallEventMock).not.toHaveBeenCalled();
  });

  it("署名が正しければイベントを処理して結果を返す", async () => {
    handlePostCallEventMock.mockResolvedValue({ outcome: "saved", turns: 2 });
    const res = await post(payload, await signed(payload));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ outcome: "saved", turns: 2 });
    expect(handlePostCallEventMock).toHaveBeenCalledWith(
      expect.objectContaining({
        event: expect.objectContaining({ type: "post_call_transcription" }),
      }),
    );
  });

  it("保存に失敗したら 500 を返して ElevenLabs の再送に任せる", async () => {
    handlePostCallEventMock.mockRejectedValue(new Error("D1 down"));
    const res = await post(payload, await signed(payload));
    expect(res.status).toBe(500);
  });
});

describe("POST /elevenlabs/voice/emotion", () => {
  const judge = (body: unknown, headers: Record<string, string> = {}) =>
    app.request(
      `${BASE}/emotion`,
      {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      },
      env,
    );
  const authorization = `Bearer ${ANONYMOUS_TOKEN}`;

  beforeEach(() => {
    vi.mocked(verifyAnonymousToken).mockResolvedValue("anon-resource");
  });

  it("未認証は 401 で、判定を呼ばない", async () => {
    const res = await judge({ reply: "やったー" });
    expect(res.status).toBe(401);
    expect(judgeEmotionMock).not.toHaveBeenCalled();
  });

  it.each(["joy", null])(
    "匿名セッションにも判定の結果 %s を返す",
    async (emotion) => {
      judgeEmotionMock.mockResolvedValue(emotion);
      const res = await judge({ reply: "やったー" }, { authorization });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ emotion });
    },
  );

  it.each([
    ["相手のことばだけ", { caller: " ふざけんな " }, { caller: "ふざけんな" }],
    ["せりふだけ", { reply: " ごめんね " }, { reply: "ごめんね" }],
    [
      "両方",
      { caller: " ふざけんな ", reply: " ごめんね " },
      { caller: "ふざけんな", reply: "ごめんね" },
    ],
  ])("%sを、前後の空白を除いて判定に渡す", async (_, body, words) => {
    judgeEmotionMock.mockResolvedValue("apology");
    const res = await judge(body, { authorization });
    expect(res.status).toBe(200);
    expect(judgeEmotionMock).toHaveBeenCalledWith({ env, words });
  });

  it("回数制限を超えたら 429 を返し、判定を呼ばない", async () => {
    emotionLimitMock.mockResolvedValue({ success: false });
    const res = await judge({ reply: "やったー" }, { authorization });
    expect(res.status).toBe(429);
    expect(judgeEmotionMock).not.toHaveBeenCalled();
  });

  it.each([
    ["どちらも無い", {}],
    ["空白だけ", { caller: "  " }],
    ["1001 字", { reply: "あ".repeat(1001) }],
  ])("%s なら 400 で、判定を呼ばない", async (_, body) => {
    const res = await judge(body, { authorization });
    expect(res.status).toBe(400);
    expect(judgeEmotionMock).not.toHaveBeenCalled();
  });
});
