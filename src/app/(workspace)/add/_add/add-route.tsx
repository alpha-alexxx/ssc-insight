"use client";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/toast-stack";
import { Skeleton } from "@/components/skeleton";
import { safeWorkspaceReturnTo } from "@/lib/filters-url";
import { attemptKeys } from "@/lib/queries/attempts";
import { planKeys } from "@/lib/queries/plan";
import { invalidateWorkspaceSummary } from "@/lib/queries/workspace-summary";
import { analyticsKeys } from "@/lib/queries/analytics";
import { useQuery } from "@tanstack/react-query";
import { clearMockHandoff, readMockHandoff } from "@/lib/ai/mock-handoff";
import { useAllAttempts } from "@/components/shared/use-analytics-data";
import { attemptDetailQueryOptions } from "@/lib/queries/attempts";
import { AddMockView } from "./add-mock-view";

/**
 * Client shell for `/add`.
 *
 * The form stays the sole save path. Two ways in:
 * - `/add?id=<attemptId>` edits a saved attempt (the detail dialog's Edit).
 * - The AI panel's reviewed draft arrives through this device's storage
 *   (`lib/ai/mock-handoff.ts`), applied once by `MockFormV2` and then cleared,
 *   so navigating away and back does not resurrect a stale draft.
 */
export function AddRoute() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl">
          <Skeleton shape="block" width="12rem" height={32} />
          <Skeleton className="mt-4" shape="block" width="100%" height={256} />
        </div>
      }
    >
      <AddRouteInner />
    </Suspense>
  );
}

function AddRouteInner() {
  const router = useRouter();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const knownAttempts = useAllAttempts();
  // The AI draft is read ONCE, in a lazy initializer, and only in the browser.
  // A lazy initializer is right here where the old store needed a subscription:
  // the writer navigates in the same tick it writes, so a draft can never
  // arrive while this component is already mounted. `MockFormV2` clears it via
  // `onConsumePrefill` only after it has actually merged it — clearing earlier
  // lost the draft irrecoverably if the form never got that far (a Suspense
  // re-mount, a load error).
  const [prefill] = useState(() => readMockHandoff());

  const editId = params.get("id") ?? "";
  const detail = useQuery({ ...attemptDetailQueryOptions(editId), enabled: !!editId });

  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <AddMockView
        key={editId || "new"}
        attempt={detail.data}
        knownAttempts={knownAttempts}
        prefill={prefill}
        onConsumePrefill={clearMockHandoff}
        onClose={() => router.push("/dashboard")}
        onSaved={async () => {
          // Every affected family, so the dashboard, history, charts and the
          // calendar all stop showing the pre-save state.
          await Promise.all([
            queryClient.invalidateQueries({ queryKey: attemptKeys.all }),
            queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
            queryClient.invalidateQueries({ queryKey: planKeys.all }),
            invalidateWorkspaceSummary(queryClient),
          ]);
          toast.success("Mock saved", {
            description: "Your progress is up to date.",
          });
          // `safeWorkspaceReturnTo` (not a bare startsWith("/")) — a value like
          // "//evil.example" is a protocol-relative navigation, not a path.
          const returnTo = safeWorkspaceReturnTo(params.get("returnTo"));
          router.push(returnTo ?? "/dashboard");
        }}
      />
    </div>
  );
}
