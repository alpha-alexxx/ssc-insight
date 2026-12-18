import { Skeleton } from "@/components/ui/skeleton";

/**
 * The custom schedules workspace's first frame: the header, the two actions
 * and the schedule table's real geometry — never a spinner, so the page does
 * not jump when the data lands.
 */
export default function PlansLoading() {
  return (
    <div className="min-w-0" aria-busy="true" aria-label="Loading your custom schedules">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-2 h-4 w-72" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton width={104} height={32} className="rounded-full" />
          <Skeleton width={136} height={32} className="rounded-full" />
        </div>
      </div>
      <div className="mt-6 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-6">
        <Skeleton className="h-4 w-32" />
        <div className="mt-4 flex flex-col gap-2" role="status">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </div>
      </div>
    </div>
  );
}
