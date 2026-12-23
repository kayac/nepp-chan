import { API_BASE } from "~/lib/api/client";
import {
  getSessionToken,
  removeSessionToken,
  setSessionToken,
} from "~/lib/auth-token";
import { setResourceId } from "~/lib/resource";

const isActive = (token: string) => {
  try {
    const payload = token.split(".")[1];
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const { exp } = JSON.parse(atob(padded)) as { exp?: unknown };
    return typeof exp === "number" && exp > Date.now() / 1000;
  } catch {
    return false;
  }
};

export const hasActiveSession = () => {
  const token = getSessionToken();
  return token !== null && isActive(token);
};

export const ensureAnonymousSession = async () => {
  if (hasActiveSession()) return;
  removeSessionToken();
  const res = await fetch(`${API_BASE}/auth/anonymous-session`, {
    method: "POST",
  });
  if (!res.ok) {
    throw new Error(
      "接続の準備ができませんでした。少し待ってからお試しください",
    );
  }
  const session = (await res.json()) as { token: string; resourceId: string };
  setSessionToken(session.token);
  setResourceId(session.resourceId);
};
