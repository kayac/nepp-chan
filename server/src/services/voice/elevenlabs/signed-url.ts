import { jstDateLabel } from "~/lib/date";
import { logger } from "~/lib/logger";

const NEWYEAR_FIRST_DAY = "2027-01-01";
const NEWYEAR_LAST_DAY = "2027-01-07";

const isNewyearSeason = (env: CloudflareBindings, now: Date) => {
  const today = jstDateLabel(now);
  const canRehearse = (env.ENVIRONMENT as string) !== "production";
  return (
    (canRehearse || today >= NEWYEAR_FIRST_DAY) && today <= NEWYEAR_LAST_DAY
  );
};

const requestSignedUrl = async (env: CloudflareBindings, agentId: string) => {
  const url = new URL(
    "/v1/convai/conversation/get-signed-url",
    "https://api.elevenlabs.io",
  );
  url.searchParams.set("agent_id", agentId);
  const res = await fetch(url, {
    headers: { "xi-api-key": env.ELEVENLABS_API_KEY },
  });
  if (!res.ok) {
    logger.error("[Voice][EL] signed url failed", undefined, {
      agentId,
      status: res.status,
      body: await res.text(),
    });
    return undefined;
  }
  const { signed_url } = (await res.json()) as { signed_url: string };
  return signed_url;
};

export const issueSignedUrl = async ({
  env,
  theme,
  now,
}: {
  env: CloudflareBindings;
  theme?: string;
  now: Date;
}) => {
  const newyearAgentId = env.ELEVENLABS_NEWYEAR_AGENT_ID;
  if (theme === "newyear" && newyearAgentId && isNewyearSeason(env, now)) {
    const signedUrl = await requestSignedUrl(env, newyearAgentId);
    if (signedUrl) return signedUrl;
  }
  return requestSignedUrl(env, env.ELEVENLABS_AGENT_ID);
};
