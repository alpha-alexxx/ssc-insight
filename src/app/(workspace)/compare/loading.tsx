import { Skeleton } from "@/components/skeleton";
import {
  RouteSkeleton,
  SkeletonHeader,
  SkeletonFilterRow,
} from "@/components/shared/route-skeleton";

/** Selection tray and saved-mock cards lead the comparison workspace. */
export default function CompareLoading() {
  return (
    <RouteSkeleton>
      <SkeletonHeader />
      <SkeletonFilterRow />
      <div className="mb-4 rounded-2xl border border-border bg-card p-4 sm:p-5">
        <Skeleton className="h-5 w-36" />
        <div className="mt-3 grid gap-2 min-[480px]:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-20 rounded-xl" />
          ))}
        </div>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,19rem),1fr))] gap-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="rounded-2xl border border-border bg-card p-4">
            <div className="flex items-center justify-between">
              <Skeleton className="h-5 w-28" />
              <Skeleton className="size-5 rounded-full" />
            </div>
            <Skeleton className="mt-3 h-3 w-48" />
            <Skeleton className="mt-2 h-3 w-32" />
            <div className="mt-4 grid grid-cols-3 gap-2">
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
              <Skeleton className="h-12 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </RouteSkeleton>
  );
}
