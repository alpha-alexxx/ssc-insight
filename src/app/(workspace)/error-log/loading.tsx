import { Skeleton } from "@/components/ui/skeleton";
import { ErrorLedgerSkeleton } from "./_error-log/error-log-skeleton";

/** The same header, three-value summary and ledger geometry as the loaded route. */
export default function ErrorLogLoading() {
  return (
    <div
      className="@container mx-auto flex w-full max-w-[1560px] flex-col gap-5"
      aria-busy="true"
      aria-label="Loading error log"
    >
      <div className="flex flex-col gap-2">
        <Skeleton width={144} height={30} />
        <Skeleton className="max-w-full" width={390} height={16} />
      </div>

      <div className="grid grid-cols-3 divide-x divide-border border-y border-border py-4">
        {["Total groups", "Unresolved", "Resolved"].map((label) => (
          <div key={label} className="flex min-w-0 flex-col gap-2 px-3 first:pl-0 sm:px-5">
            <span className="text-xs text-muted-foreground">{label}</span>
            <Skeleton width={48} height={28} />
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Skeleton className="max-w-full" width={286} height={40} />
          <Skeleton width={100} height={16} />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="min-w-0 flex-1" height={44} />
          <Skeleton width={94} height={44} />
          <Skeleton className="hidden @min-[46rem]:block" width={94} height={44} />
          <Skeleton className="hidden @min-[46rem]:block" width={148} height={44} />
        </div>
      </div>

      <ErrorLedgerSkeleton />
    </div>
  );
}
