import { Skeleton } from "@/components/ui/skeleton";
import { MetricCardSkeleton } from "@/components/ui/metric-card";

/** Loading skeleton for calendar — mirrors the route's real geometry:
 * a page header, the four-cell metric strip, the year-progress strip, the
 * toolbar, then the month surface used by the route's default mode. */
export default function CalendarLoading() {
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
        <div className="flex gap-2">
          <Skeleton width={104} height={32} />
          <Skeleton width={88} height={32} />
        </div>
      </div>
      {/* The calendar's overview cards */}
      <div className="mb-4">
        <MetricCardSkeleton
          label="Loading the calendar overview"
          count={3}
          cols={3}
          chart={false}
        />
      </div>
      {/* The year-progress strip */}
      <div className="mb-4 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="mt-3 h-20 w-full" />
      </div>
      {/* The toolbar: period title, then movement + mode + layers */}
      <div className="mb-4 border-b border-border pb-3">
        <Skeleton width={224} height={24} />
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Skeleton width={96} height={28} className="rounded-full" />
          <Skeleton width={72} height={28} className="rounded-full" />
          <Skeleton width={264} height={28} className="rounded-full" />
        </div>
      </div>
      {/* The month surface */}
      <div className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
        <Skeleton className="h-5 w-40" />
        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {Array.from({ length: 35 }, (_, i) => (
            <Skeleton key={i} className="h-14 w-full sm:h-24" />
          ))}
        </div>
      </div>
    </div>
  );
}
