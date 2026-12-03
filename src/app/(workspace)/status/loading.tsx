import { Skeleton } from "@/components/skeleton";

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

      <div className="rounded-[22px] border border-border px-4 py-4 @md:px-5">
        <Skeleton width={210} height={22} />
        <div className="mt-4 flex flex-col gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-3">
                <Skeleton width={120} height={16} />
                <Skeleton width={70} height={14} />
              </div>
              <Skeleton className="max-w-full" height={32} />
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton width={160} height={16} />
          <Skeleton width={180} height={40} />
        </div>
        <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border">
          <div className="hidden items-center gap-4 border-b border-border px-4 py-3 @max-[34rem]:hidden">
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="flex-1" height={14} />
            ))}
          </div>
          <div className="divide-y divide-border">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="flex items-center gap-3 px-4 py-3">
                <Skeleton width={68} height={20} />
                <Skeleton className="min-w-0 flex-1" height={16} />
                <Skeleton width={76} height={20} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
