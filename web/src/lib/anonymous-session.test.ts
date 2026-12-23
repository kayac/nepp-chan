import { HttpResponse, http } from "msw";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSessionToken, setSessionToken } from "~/lib/auth-token";
import { getResourceId } from "~/lib/resource";
import { server } from "~/test/msw-server";
import { ensureAnonymousSession } from "./anonymous-session";

const SESSION_URL = "http://localhost:8787/auth/anonymous-session";
const issue = vi.fn();

const tokenUntil = (seconds: number) =>
  `header.${btoa(JSON.stringify({ exp: Date.now() / 1000 + seconds }))}.signature`;

beforeEach(() => {
  localStorage.clear();
  issue.mockReset();
  issue.mockImplementation(() =>
    HttpResponse.json({ token: "new-token", resourceId: "res-1" }),
  );
  server.use(http.post(SESSION_URL, issue));
});

describe("ensureAnonymousSession", () => {
  it("期限内のトークンがあれば、それを使い続ける", async () => {
    const token = tokenUntil(60);
    setSessionToken(token);
    await ensureAnonymousSession();
    expect(getSessionToken()).toBe(token);
    expect(issue).not.toHaveBeenCalled();
  });

  it("トークンが無ければ、新しく取って残す", async () => {
    await ensureAnonymousSession();
    expect(getSessionToken()).toBe("new-token");
    expect(getResourceId()).toBe("res-1");
  });

  it.each([
    ["期限切れ", tokenUntil(-1)],
    ["壊れている", "invalid-token"],
  ])("トークンが%sなら、新しく取って残す", async (_, token) => {
    setSessionToken(token);
    await ensureAnonymousSession();
    expect(getSessionToken()).toBe("new-token");
    expect(getResourceId()).toBe("res-1");
  });

  it("取れなければ throw し、使えないトークンは残さない", async () => {
    setSessionToken(tokenUntil(-1));
    issue.mockImplementation(() =>
      HttpResponse.json({ error: "boom" }, { status: 500 }),
    );
    await expect(ensureAnonymousSession()).rejects.toThrow(
      "接続の準備ができませんでした",
    );
    expect(getSessionToken()).toBeNull();
  });
});
