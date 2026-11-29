import { Skeleton } from "@/components/skeleton";

/**
 * Loading skeleton for /plan/[date] — mirrors the route's real geometry:
 * the day-stepping group, the serif masthead with its three figures, the
 * two-block work section, the habits/revision pair, the notes card and the
 * attempts band beside the context rail.
 */
export default function PlanDayLoading() {
  return (
    <div className="mx-auto w-full max-w-6xl" aria-busy="true">
      <span className="sr-only" role="status">
        Loading…
      </span>
      {/* Navigation: day group · Calendar · Week · Add mock record */}
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <Skeleton width={168} height={36} className="rounded-full" />
        <Skeleton width={88} height={36} className="rounded-full" />
        <Skeleton width={72} height={36} className="rounded-full" />
        <Skeleton width={140} height={36} className="ml-auto rounded-full" />
      </div>
      {/* Masthead: serif title, dateline, then the divided figure strip */}
      <div className="border-b border-border pb-4">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
          <div className="w-full max-w-sm">
            <Skeleton width={248} height={36} />
            <Skeleton className="mt-3" width={216} height={12} />
            <Skeleton className="mt-2" width={148} height={12} />
          </div>
          <div className="grid w-full grid-cols-3 gap-3 sm:w-64">
            {Array.from({ length: 3 }, (_, i) => (
              <div key={i}>
                <Skeleton width={40} height={11} />
                <Skeleton className="mt-1.5" width={52} height={22} />
                <Skeleton className="mt-2" width="100%" height={2} />
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex flex-col gap-6">
          {/* Today's work: a guidance line, then two labelled blocks */}
          <div>
            <div className="mb-3 flex items-center gap-3">
              <Skeleton width="60%" height={11} />
              <Skeleton className="ml-auto" width={104} height={28} />
            </div>
            <Panel rows={3} />
            <div className="mt-5">
              <Panel rows={2} />
            </div>
          </div>
          {/* Habits and revision, side by side from md */}
          <div className="grid gap-4 md:grid-cols-2">
            <Panel rows={4} />
            <Panel rows={3} />
          </div>
          {/* Day notes */}
          <Panel rows={4} />
          {/* Logged attempts band */}
          <div>
            <Skeleton width={148} height={18} />
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Skeleton shape="block" height={104} className="rounded-xl" />
              <Skeleton shape="block" height={104} className="rounded-xl" />
            </div>
          </div>
        </div>
        {/* Context rail — one column until it drops into the flow */}
        <div className="flex flex-col gap-3">
          <Panel rows={2} />
          <Panel rows={5} />
        </div>
      </div>
    </div>
  );
}

/** One token-composed panel box with a heading rule and N list rows. */
function Panel({ rows }: { rows: number }) {
  return (
    <div className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]">
      <Skeleton className="h-4 w-28" />
      <div className="mt-4 space-y-3">
        {Array.from({ length: rows }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </div>
    </div>
  );
}
