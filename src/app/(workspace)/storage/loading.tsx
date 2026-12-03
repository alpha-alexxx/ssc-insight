import { Skeleton } from "@/components/skeleton";

/**
 * The cloud library's first frame: the masthead, the switch, the ledger, the
 * category band, the folder row and the recent tiles at their real geometry —
 * never a spinner, so the page does not jump when the data lands.
 *
 * Dimensions are passed as `width`/`height` rather than utility classes: the
 * Skeleton owns its inline size, so an `h-40` class loses to its default line
 * height and the shape collapses to a rule.
 */
export default function FilesLoading() {
  return (
    <div
      className="min-w-0"
      aria-busy="true"
      aria-label="Loading your cloud files"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <Skeleton shape="block" width={208} height={32} className="rounded-md" />
          <Skeleton shape="block" width={288} height={14} className="mt-2.5" />
        </div>
        <Skeleton shape="circle" width={104} height={32} />
      </div>

      <Skeleton shape="block" width={256} height={34} className="mt-4" />

      <div className="mt-6 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)] sm:p-5">
        <div className="flex items-center gap-4">
          <Skeleton shape="circle" width={84} height={84} />
          <div>
            <Skeleton shape="block" width={128} height={16} />
            <Skeleton shape="block" width={176} height={12} className="mt-2" />
            <Skeleton shape="block" width={96} height={12} className="mt-2" />
          </div>
        </div>
        <Skeleton shape="block" width="100%" height={10} className="mt-5" />
        <Skeleton shape="block" width={256} height={12} className="mt-3" />
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} shape="block" height={58} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} shape="block" height={64} />
        ))}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} shape="block" height={200} />
        ))}
      </div>
    </div>
  );
}
