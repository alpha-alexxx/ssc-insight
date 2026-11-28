import { Skeleton } from "@/components/skeleton";
import {
  RouteSkeleton,
  SkeletonHeader,
  SkeletonList,
} from "@/components/shared/route-skeleton";

/** Loading skeleton for trash — mirrors the route's real geometry: the
 * LiquidTabs kind strip, the search field, the View/Sort segments and the
 * retention hint, not the generic h-9 filter row other routes use. */
export default function TrashLoading() {
  return (
    <RouteSkeleton>
      <SkeletonHeader action={false} />
      <div className="mb-4 space-y-1.5" aria-hidden="true">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton shape="block" className="h-8 w-64 rounded-full" />
          <Skeleton shape="block" className="h-7 w-40 rounded-xl" />
          <Skeleton shape="block" className="h-7 w-36 rounded-full" />
          <Skeleton shape="block" className="h-7 w-36 rounded-full" />
        </div>
        <Skeleton shape="block" className="h-3.5 w-52" />
      </div>
      <SkeletonList rows={6} />
    </RouteSkeleton>
  );
}
