import { Skeleton } from "@/components/skeleton";

/**
 * The cloud library's first frame: the header, the toolbar, the meter and the
 * tile grid's real geometry — never a spinner, so the page does not jump when
 * the data lands.
 */
export default function FilesLoading() {
  return (
    <div className="min-w-0" aria-busy="true" aria-label="Loading your cloud files">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Skeleton className="h-7 w-44" />
          <Skeleton className="mt-2 h-4 w-80" />
        </div>
        <Skeleton width={104} height={32} className="rounded-full" />
      </div>
      <div className="mt-6 flex flex-wrap items-center gap-2">
        <Skeleton className="h-9 flex-1 rounded-lg" />
        <Skeleton width={168} height={36} className="rounded-lg" />
        <Skeleton width={88} height={36} className="rounded-lg" />
        <Skeleton width={104} height={32} className="rounded-full" />
      </div>
      <div className="mt-4 flex items-center gap-3">
        <Skeleton className="h-1.5 flex-1 rounded-full" />
        <Skeleton width={150} height={14} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" role="status">
        {Array.from({ length: 8 }, (_, index) => (
          <Skeleton key={index} className="h-40 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
