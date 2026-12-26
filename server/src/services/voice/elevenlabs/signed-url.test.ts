import { beforeEach, describe, expect, it, vi } from "vitest";
import { issueSignedUrl } from "./signed-url";

const envOf = (vars: Record<string, string> = {}) =>
  ({
    ENVIRONMENT: "production",
    ELEVENLABS_API_KEY: "xi-key",
    ELEVENLABS_AGENT_ID: "usual",
    ELEVENLABS_NEWYEAR_AGENT_ID: "newyear",
    ...vars,
  }) as unknown as CloudflareBindings;

const NEWYEAR_DAY = new Date("2027-01-03T12:00:00+09:00");

const failing = new Set<string>();
const fetchMock = vi.fn(async (input: URL) => {
  const agentId = input.searchParams.get("agent_id") ?? "";
  return failing.has(agentId)
    ? new Response("agent not found", { status: 404 })
    : Response.json({ signed_url: `wss://el/${agentId}` });
});

beforeEach(() => {
  failing.clear();
  fetchMock.mockClear();
  vi.stubGlobal("fetch", fetchMock);
});

describe("issueSignedUrl", () => {
  it.each([
    ["2026-12-31T23:59:59+09:00", "usual"],
    ["2027-01-01T00:00:00+09:00", "newyear"],
    ["2027-01-07T23:59:59+09:00", "newyear"],
    ["2027-01-08T00:00:00+09:00", "usual"],
    ["2028-01-03T12:00:00+09:00", "usual"],
  ])("本番の年賀版の通話は、%s には %s の設定で話す", async (now, agentId) => {
    const signedUrl = await issueSignedUrl({
      env: envOf(),
      theme: "newyear",
      now: new Date(now),
    });
    expect(signedUrl).toBe(`wss://el/${agentId}`);
  });

  it.each([
    ["2026-12-26T12:00:00+09:00", "newyear"],
    ["2027-01-08T00:00:00+09:00", "usual"],
  ])(
    "本番でなければ元日より前から試せるが、期限は同じ（%s は %s）",
    async (now, agentId) => {
      const signedUrl = await issueSignedUrl({
        env: envOf({ ENVIRONMENT: "development" }),
        theme: "newyear",
        now: new Date(now),
      });
      expect(signedUrl).toBe(`wss://el/${agentId}`);
    },
  );

  it.each([undefined, "usual", "summer"])(
    "お正月の間でも、theme が %s の通話はいつもの設定だけを使う",
    async (theme) => {
      const signedUrl = await issueSignedUrl({
        env: envOf(),
        theme,
        now: NEWYEAR_DAY,
      });
      expect(signedUrl).toBe("wss://el/usual");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it.each([undefined, ""])(
    "お正月用の設定が %j なら、いつもの設定で話す",
    async (newyear) => {
      const signedUrl = await issueSignedUrl({
        env: envOf({ ELEVENLABS_NEWYEAR_AGENT_ID: newyear as string }),
        theme: "newyear",
        now: NEWYEAR_DAY,
      });
      expect(signedUrl).toBe("wss://el/usual");
      expect(fetchMock).toHaveBeenCalledTimes(1);
    },
  );

  it("お正月用の設定が ElevenLabs に無ければ、いつもの設定で話す", async () => {
    failing.add("newyear");
    const signedUrl = await issueSignedUrl({
      env: envOf(),
      theme: "newyear",
      now: NEWYEAR_DAY,
    });
    expect(signedUrl).toBe("wss://el/usual");
  });

  it("いつもの設定でも取れなければ、undefined を返す", async () => {
    failing.add("newyear").add("usual");
    const signedUrl = await issueSignedUrl({
      env: envOf(),
      theme: "newyear",
      now: NEWYEAR_DAY,
    });
    expect(signedUrl).toBeUndefined();
  });
});
