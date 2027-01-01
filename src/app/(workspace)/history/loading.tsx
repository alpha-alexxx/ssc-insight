import { Skeleton } from "@/components/ui/skeleton";
import { MetricStripSkeleton } from "@/components/ui/metric-strip";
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
      {/* Ruled readings, matching the loaded MetricBand */}
      <MetricStripSkeleton
        label="Loading history readings"
        variant="ruled"
        className="md:grid-cols-4"
      />
      {/* The hairline filter band */}
      <div className="flex flex-col gap-2 border-b border-border py-grouped sm:flex-row sm:flex-wrap sm:items-center sm:gap-2">
        <Skeleton width={132} height={28} />
        <Skeleton width={184} height={28} />
        <Skeleton className="sm:ml-auto" width={208} height={28} />
      </div>
      {/* The list section: header row, hairline, masonry */}
      <div className="mt-region">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-grouped">
          <Skeleton width={144} height={14} />
          <Skeleton width={176} height={28} />
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-related border-t border-border pt-grouped">
          {Array.from({ length: 6 }, (_, i) => (
            <AttemptCardSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  );
}
