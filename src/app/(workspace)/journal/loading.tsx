import { Skeleton } from "@/components/skeleton";

export default function Loading() {
  return (
    <div
      className="@container/journal flex min-h-0 flex-1 flex-col"
      aria-label="Loading journal"
      role="status"
    >
      <div className="flex shrink-0 flex-wrap gap-3 border-b border-border px-5 py-3">
        {["Today", "Timeline", "Insights", "Letters"].map((view) => (
          <Skeleton key={view} className="h-9 w-20" />
        ))}
      </div>
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="min-w-0 flex-1 space-y-6 overflow-hidden p-4 sm:p-10">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-9 w-28" />
          <div className="min-h-96 rounded-xl border border-border bg-card p-6 sm:p-10">
            <Skeleton className="h-9 w-2/3" />
            <Skeleton className="mt-10 h-5 w-full" />
            <Skeleton className="mt-4 h-5 w-4/5" />
            <Skeleton className="mt-4 h-5 w-3/5" />
          </div>
        </div>
        <div className="hidden w-[318px] shrink-0 space-y-8 border-l border-border bg-card p-5 @min-[1120px]/journal:block">
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}
