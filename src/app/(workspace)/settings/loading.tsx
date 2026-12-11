import { Skeleton } from "@/components/skeleton";
import { RouteSkeleton } from "@/components/shared/route-skeleton";

/** Loading skeleton for settings — mirrors the route's real geometry. */
export default function SettingsLoading() {
  return (
    <RouteSkeleton>
      <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-5 xl:grid-cols-[220px_minmax(0,1fr)] xl:gap-6">
        <div className="flex gap-2 overflow-hidden lg:flex-col lg:gap-5">
          <div className="hidden items-center gap-3 border-b border-border pb-5 lg:flex">
            <Skeleton shape="circle" width={40} />
            <div className="min-w-0 flex-1">
              <Skeleton className="w-24" />
              <Skeleton className="mt-2 w-32" />
            </div>
          </div>
          {Array.from({ length: 7 }, (_, index) => (
            <Skeleton key={index} className="h-9 w-28 shrink-0 lg:w-full" />
          ))}
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-card">
          <div className="border-b border-border p-4 sm:p-6">
            <Skeleton className="h-5 w-40" />
            <Skeleton className="mt-2 w-72" />
          </div>
          <div className="flex flex-col gap-5 p-4 sm:p-6">
            <Skeleton className="h-9 w-56" />
            {Array.from({ length: 3 }, (_, index) => (
              <div
                key={index}
                className="flex flex-col gap-2 border-b border-border pb-5 last:border-0"
              >
                <Skeleton className="h-4 w-32" />
                <Skeleton className="w-72" />
                <Skeleton className="h-10" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </RouteSkeleton>
  );
}
