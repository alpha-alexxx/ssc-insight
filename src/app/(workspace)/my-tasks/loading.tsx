import { Skeleton } from "@/components/ui/skeleton";

/** Loading skeleton for my-tasks — mirrors the route's real geometry: the page
 * header, the KPI strip, the work column (toolbar, quick-add pill, board
 * sections with rows) and the sticky ring-calendar rail. */
export default function MytasksLoading() {
  return (
    <div
      className="mx-auto w-full max-w-[1560px] @container/mt-page"
      aria-busy="true"
      aria-live="polite"
    >
      <span className="sr-only" role="status">
        Loading…
      </span>
      {/* Page header */}
      <div className="mb-5 grid grid-cols-1 gap-y-3 border-b border-border pb-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-start md:gap-x-4">
        <div className="min-w-0">
          <Skeleton width={160} height={28} />
          <Skeleton className="mt-2 max-w-full" width={288} height={12} />
        </div>
        <div className="flex gap-2">
          <Skeleton width={96} height={36} />
          <Skeleton width={96} height={36} />
          <Skeleton width={112} height={36} />
        </div>
      </div>
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {Array.from({ length: 4 }, (_, cell) => (
          <div
            key={cell}
            className="rounded-2xl bg-card p-3 shadow-[inset_0_0_0_1px_var(--border)]"
          >
            <Skeleton width={72} height={11} />
            <div className="mt-1.5 flex items-center gap-2">
              <Skeleton width={48} height={24} />
              {cell === 0 && <Skeleton shape="circle" width={30} />}
            </div>
            <Skeleton className="mt-1" width={96} height={11} />
          </div>
        ))}
      </div>
      {/* Work column + rail */}
      <div className="mt-5 grid items-start gap-5 @5xl/mt-page:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <div className="flex flex-col gap-3">
          {/* Toolbar row */}
          <div className="flex flex-wrap gap-2">
            <Skeleton className="min-w-0 flex-1 basis-52" height={36} />
            <Skeleton width={88} height={32} />
            <Skeleton width={132} height={32} />
          </div>
          {/* Quick-add pill */}
          <Skeleton className="rounded-full" height={44} />
          {/* Board sections */}
          {["Overdue", "To do", "In progress"].map((section) => (
            <div
              key={section}
              className="rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]"
            >
              <div className="flex items-center gap-2 px-3 py-2.5">
                <Skeleton shape="circle" width={8} />
                <Skeleton width={92} height={13} />
                <Skeleton width={20} height={11} />
              </div>
              <div className="space-y-1.5 px-2 pb-2">
                {Array.from({ length: section === "To do" ? 3 : 2 }, (_, row) => (
                  <div
                    key={row}
                    className="flex items-center gap-2 rounded-lg border border-border px-2 py-2"
                  >
                    <Skeleton width={14} height={14} />
                    <Skeleton shape="circle" width={16} />
                    <Skeleton width={180} height={13} />
                    <Skeleton className="ml-auto" width={56} height={11} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {/* Rail: ring calendar */}
        <div className="hidden flex-col gap-4 @5xl/mt-page:flex">
          <div className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]">
            <Skeleton width={110} height={20} />
            <Skeleton className="mt-2" width={150} height={11} />
            <Skeleton className="mt-3" height={168} />
            <Skeleton className="mt-3" height={64} />
          </div>
        </div>
      </div>
    </div>
  );
}
