import { useEffect, useState } from "react";
import {
  ensureAnonymousSession,
  hasActiveSession,
} from "~/lib/anonymous-session";

export const useAnonymousSession = () => {
  const [hadSession] = useState(hasActiveSession);
  const [isReady, setIsReady] = useState(hadSession);

  useEffect(() => {
    if (isReady) return;
    ensureAnonymousSession()
      .catch((error) => {
        console.error("[Session] Failed to acquire session token", error);
      })
      .finally(() => setIsReady(true));
  }, [isReady]);

  return { isReady, isFirstVisit: !hadSession };
};
