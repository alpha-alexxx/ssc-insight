import { Skeleton } from "@/components/skeleton";

/** The same header, three-value summary and ledger geometry as the loaded route. */
export default function ErrorLogLoading() {
  return (
    <div className="@container mx-auto flex w-full max-w-[1560px] flex-col gap-5" aria-busy="true" aria-label="Loading error log">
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
          <Skeleton className="hidden @3xl:block" width={94} height={44} />
          <Skeleton className="hidden @3xl:block" width={148} height={44} />
        </div>
      </div>

      <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border">
        <div className="hidden items-center gap-4 border-b border-border px-4 py-3 @3xl:flex">
          <Skeleton width={18} height={18} />
          <span className="flex-1 text-xs text-muted-foreground">Error</span>
          <span className="w-20 text-xs text-muted-foreground">Severity</span>
          <span className="w-20 text-xs text-muted-foreground">Status</span>
          <span className="w-28 text-right text-xs text-muted-foreground">Last seen</span>
        </div>
        <div className="divide-y divide-border">
          {Array.from({ length: 6 }, (_, index) => (
            <div key={index} className="flex items-start gap-3 px-4 py-4 sm:gap-4">
              <Skeleton width={18} height={18} />
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Skeleton className="max-w-full" width={340} height={16} />
                <Skeleton className="max-w-full" width={210} height={12} />
                <div className="flex gap-2 @3xl:hidden">
                  <Skeleton width={52} height={18} />
                  <Skeleton width={70} height={18} />
                </div>
              </div>
              <Skeleton className="hidden @3xl:block" width={68} height={20} />
              <Skeleton className="hidden @3xl:block" width={68} height={20} />
              <Skeleton className="hidden @3xl:block" width={112} height={16} />
            </div>
          ))}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <Skeleton width={110} height={16} />
        <Skeleton width={148} height={40} />
      </div>
    </div>
  );
}
