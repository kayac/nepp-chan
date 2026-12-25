import { type ComponentType, lazy, Suspense } from "react";
import { RootLayout } from "~/components/RootLayout";
import { getCurrentSearchParams } from "~/lib/redirect";

const LiveCall = lazy(async () => ({
  default: (await import("./LiveCall")).LiveCall,
}));
const ReplayCall = lazy(async () => ({
  default: (await import("./replay/ReplayCall")).ReplayCall,
}));
const LookGallery = lazy(async () => ({
  default: (await import("./looks/LookGallery")).LookGallery,
}));

const TRIALS = new Map<string | null, ComponentType>([
  ["replay", ReplayCall],
  ["looks", LookGallery],
]);

export const CallLive2DPage = () => {
  const Call = TRIALS.get(getCurrentSearchParams().get("call")) ?? LiveCall;

  return (
    <RootLayout>
      <div className="flex h-dvh flex-col">
        <Suspense>
          <Call />
        </Suspense>
      </div>
    </RootLayout>
  );
};
