import { Skeleton } from "@/components/ui/skeleton";

/** The ledger switches to labelled cards at the same 46rem container width. */
export function ErrorLedgerSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading error groups"
      aria-busy="true"
      className="@container overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card"
    >
      <div className="hidden items-center gap-4 border-b border-border bg-secondary/40 px-4 py-3 @min-[46rem]:flex">
        {[
          ["selection", 20],
          ["error", 220],
          ["severity", 72],
          ["source", 72],
          ["status", 72],
          ["occurrences", 86],
          ["last-seen", 104],
          ["actions", 112],
        ].map(([name, width]) => (
          <Skeleton
            key={name}
            width={width}
            height={14}
            className={name === "error" ? "flex-1" : ""}
          />
        ))}
      </div>
      <div className="grid gap-2.5 p-2.5 @min-[46rem]:gap-0 @min-[46rem]:p-0">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] gap-x-3 rounded-[var(--radius-card)] border border-border bg-card px-3 py-3 @min-[46rem]:grid-cols-[20px_minmax(0,2.4fr)_minmax(4.5rem,0.7fr)_minmax(4.5rem,0.7fr)_minmax(4rem,0.6fr)_minmax(5rem,0.7fr)_minmax(5rem,0.8fr)_minmax(6rem,0.9fr)] @min-[46rem]:items-center @min-[46rem]:rounded-none @min-[46rem]:border-0 @min-[46rem]:border-b @min-[46rem]:px-4"
          >
            <Skeleton
              width={20}
              height={20}
              className="col-span-2 justify-self-end @min-[46rem]:col-span-1"
            />
            <div className="col-span-2 flex min-w-0 flex-col gap-2 @min-[46rem]:col-span-1">
              <Skeleton className="max-w-full" width={310} height={16} />
              <Skeleton className="max-w-full" width={190} height={12} />
            </div>
            <Skeleton width={70} height={20} />
            <Skeleton width={62} height={18} />
            <Skeleton width={68} height={20} />
            <Skeleton width={32} height={16} />
            <Skeleton width={94} height={16} />
            <Skeleton
              width={82}
              height={32}
              className="col-span-2 justify-self-end @min-[46rem]:col-span-1"
            />
          </div>
        ))}
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-border px-3 py-3 sm:px-4">
        <Skeleton width={110} height={14} />
        <Skeleton width={148} height={36} />
      </div>
    </div>
  );
}
