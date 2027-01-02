import { Skeleton } from "@/components/ui/skeleton";
import { RouteSkeleton, SkeletonHeader, SkeletonFilterRow } from "@/components/ui/route-skeleton";

/** KPI band and findings lead, followed by the full-width trend evidence. */
export default function PerformanceLoading() {
  return (
    <RouteSkeleton>
      <SkeletonHeader />
      <SkeletonFilterRow />
      <div
        className="mb-5 grid grid-cols-2 gap-grouped lg:grid-cols-4"
        role="status"
        aria-busy="true"
        aria-label="Loading the score summary"
      >
        <span className="sr-only">Loading the score summary</span>
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="min-h-40 rounded-2xl" />
        ))}
      </div>
      <div className="mb-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <Skeleton className="h-5 w-40" />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-[4.5rem] rounded-xl" />
          ))}
        </div>
      </div>
      <div className="mb-4 flex items-center gap-3">
        <Skeleton className="h-4 w-48" />
        <Skeleton className="h-px flex-1" />
      </div>
      <div className="mb-5 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <Skeleton className="h-5 w-40" />
        <Skeleton className="mt-4 h-64 w-full" />
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-2xl" />
        <Skeleton className="h-72 rounded-2xl" />
      </div>
      <Skeleton className="mt-5 h-72 rounded-2xl" />
      <Skeleton className="mt-5 h-80 rounded-2xl" />
    </RouteSkeleton>
  );
}
