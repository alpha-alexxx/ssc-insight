import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading skeleton for the dashboard — it mirrors the route's real geometry:
 * the lead block, the three-cell current-view strip, the two work panes, the
 * three-column progress band, the week band, the support row and the
 * performance preview. Nothing shifts when the data lands.
 */
export default function DashboardLoading() {
  return (
    <div className="mx-auto w-full max-w-[1560px]" aria-busy="true" aria-live="polite">
      <span className="sr-only" role="status">
        Loading…
      </span>

      {/* Lead block: position row, title row, two readings. */}
      <div className="overflow-hidden rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]">
        <div className="px-region pt-region sm:px-5 sm:pt-5">
          <div className="flex flex-wrap items-center justify-between gap-grouped">
            <Skeleton width={190} height={12} />
            <Skeleton width={186} height={36} />
          </div>
          <div className="mt-grouped flex flex-wrap items-end justify-between gap-grouped pb-region">
            <div className="min-w-0">
              <Skeleton width={210} height={30} />
              <Skeleton className="mt-related max-w-full" width={340} height={12} />
            </div>
            <div className="flex w-full gap-related sm:w-auto">
              <Skeleton width={104} height={32} />
              <Skeleton width={104} height={32} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
          {Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="flex items-start gap-grouped px-region py-grouped sm:px-5">
              <div className="flex-1">
                <Skeleton width={84} height={12} />
                <Skeleton className="mt-attached" width={64} height={24} />
                <Skeleton className="mt-related" height={2} />
                <Skeleton className="mt-attached" width={112} height={11} />
              </div>
              <Skeleton shape="circle" width={28} />
            </div>
          ))}
        </div>
      </div>

      {/* Current-view strip. */}
      <Skeleton className="mt-region" height={104} />

      {/* Study plan and personal tasks. */}
      <div className="mt-section grid gap-region xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Skeleton height={266} />
        <Skeleton height={266} />
      </div>

      {/* Progress / upcoming / revision band. */}
      <div className="mt-region grid gap-region lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,0.85fr)]">
        <Skeleton height={216} />
        <Skeleton height={216} />
        <Skeleton height={216} />
      </div>

      {/* Week band. */}
      <Skeleton className="mt-region" height={168} />

      {/* Recent attempts and coach. */}
      <div className="mt-region grid gap-region xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Skeleton height={236} />
        <Skeleton height={236} />
      </div>

      {/* Performance preview. */}
      <Skeleton className="mt-region" height={240} />
    </div>
  );
}
