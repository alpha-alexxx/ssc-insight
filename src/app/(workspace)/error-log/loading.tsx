import { Skeleton } from "@/components/skeleton";

/** Loading skeleton for /error-log — mirrors the route's real geometry. */
export default function ErrorLogLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1560px]"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only" role="status">
        Loading…
      </span>

      {/* Page header */}
      <div className="mb-5 flex items-start justify-between gap-4 border-b border-border pb-4">
        <div className="min-w-0">
          <Skeleton width={160} height={28} />
          <Skeleton className="mt-2 max-w-full" width={260} height={12} />
        </div>
        <Skeleton width={104} height={36} />
      </div>

      {/* Stat cards */}
      <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <Skeleton key={i} shape="block" height={80} />
        ))}
      </div>

      {/* Filter row */}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Skeleton width={260} height={36} />
        <Skeleton width={112} height={36} />
        <Skeleton width={112} height={36} />
        <Skeleton width={112} height={36} />
      </div>

      {/* Table rows */}
      <div className="rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]">
        <div className="divide-y divide-border">
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-3">
              <Skeleton shape="circle" width={16} />
              <Skeleton width={72} height={20} />
              <Skeleton width={64} height={20} />
              <Skeleton className="flex-1" width={180} height={14} />
              <Skeleton width={96} height={14} />
              <Skeleton width={56} height={14} />
            </div>
          ))}
        </div>
        <div className="flex items-center justify-between border-t border-border px-4 py-3">
          <Skeleton width={96} height={32} />
          <Skeleton width={128} height={14} />
          <Skeleton width={96} height={32} />
        </div>
      </div>
    </div>
  );
}