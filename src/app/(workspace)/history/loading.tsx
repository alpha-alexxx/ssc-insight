import { Skeleton } from "@/components/ui/skeleton";
import { AttemptCardSkeleton } from "@/features/attempts/client/attempt-card";

/** Loading skeleton for history — mirrors the route's real geometry. */
export default function HistoryLoading() {
  return (
    <div className="mx-auto w-full max-w-[1560px]" aria-busy="true" aria-live="polite">
      <span className="sr-only" role="status">
        Loading…
      </span>
      {/* Page header */}
      <div className="mb-5 grid grid-cols-1 gap-y-3 border-b border-border pb-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4">
        <div className="min-w-0">
          <Skeleton width={192} height={28} />
          <Skeleton className="mt-2 max-w-full" width={288} height={12} />
        </div>
        <Skeleton width={128} height={36} />
      </div>
      {/* The filter row */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Skeleton width={224} height={36} />
        <Skeleton width={128} height={36} />
        <Skeleton width={128} height={36} />
        <Skeleton width={160} height={36} />
      </div>
      {/* The initial client frame uses the shared mock-card skeleton too. */}
      <div className="rounded-2xl border border-border bg-card p-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-8 w-40" />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <AttemptCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
