import { Skeleton } from "@/components/ui/skeleton";
import { StatusHistorySkeleton } from "./_status/status-skeleton";

/** The same header, totals, dependency strip, bars and table geometry as the loaded route. */
export default function StatusLoading() {
  return (
    <div
      className="@container mx-auto flex w-full max-w-[1560px] flex-col gap-5"
      aria-busy="true"
      aria-label="Loading API status"
    >
      <div className="flex flex-col gap-2 border-b border-border pb-4">
        <Skeleton width={128} height={28} />
        <Skeleton className="max-w-full" width={470} height={16} />
        <Skeleton width={190} height={18} />
      </div>

      <div>
        <div className="grid grid-cols-2 divide-y divide-border border-y border-border sm:grid-cols-4 sm:divide-y-0 sm:divide-x">
          {["Routes", "Healthy", "Failing", "Not checked"].map((label) => (
            <div key={label} className="flex min-w-0 flex-col gap-2 px-3 py-3 first:pl-0 sm:px-5">
              <span className="text-xs text-muted-foreground">{label}</span>
              <Skeleton width={44} height={28} />
            </div>
          ))}
        </div>
        <Skeleton className="mt-2 max-w-full" width={360} height={14} />
      </div>

      <div className="flex flex-col gap-2">
        <Skeleton width={104} height={12} />
        <div className="grid gap-2 sm:grid-cols-2 @3xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="max-w-full" height={38} />
          ))}
        </div>
      </div>

      <StatusHistorySkeleton />
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton width={160} height={16} />
          <Skeleton width={180} height={40} />
        </div>
        <div className="@container overflow-hidden rounded-[var(--radius-panel)] border border-border">
          <div className="hidden items-center gap-4 border-b border-border px-4 py-3 @min-[34rem]:flex">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="flex-1" height={14} />
            ))}
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 8 }, (_, index) => (
              <div
                key={index}
                className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-3 @min-[34rem]:grid-cols-[minmax(0,1.1fr)_minmax(0,2.2fr)_minmax(0,0.9fr)_92px_100px_minmax(0,0.9fr)] @min-[34rem]:px-4"
              >
                <Skeleton width={68} height={20} />
                <Skeleton className="min-w-0 flex-1" height={16} />
                <Skeleton width={76} height={20} className="hidden max-w-full @min-[34rem]:block" />
                <Skeleton width={54} height={16} className="hidden max-w-full @min-[34rem]:block" />
                <Skeleton width={58} height={16} className="hidden max-w-full @min-[34rem]:block" />
                <Skeleton width={76} height={20} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
