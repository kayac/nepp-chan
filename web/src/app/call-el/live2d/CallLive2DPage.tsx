import { lazy, Suspense } from "react";
import { RootLayout } from "~/components/RootLayout";
import { getCurrentSearchParams } from "~/lib/redirect";

const LiveCall = lazy(async () => ({
  default: (await import("./LiveCall")).LiveCall,
}));
const ReplayCall = lazy(async () => ({
  default: (await import("./ReplayCall")).ReplayCall,
}));

/** ?call=replay は、外部につながない作り物の会話。画面を確かめるときに使う */
export const CallLive2DPage = () => {
  const replay = getCurrentSearchParams().get("call") === "replay";

  return (
    <RootLayout>
      <div className="flex h-dvh flex-col">
        <Suspense>{replay ? <ReplayCall /> : <LiveCall />}</Suspense>
      </div>
    </RootLayout>
  );
};
