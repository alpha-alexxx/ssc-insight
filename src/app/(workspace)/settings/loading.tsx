import { Skeleton } from "@/components/ui/skeleton";
import { RouteSkeleton } from "@/components/ui/route-skeleton";

/**
 * Loading skeleton for settings: the section header over one column of cards.
 * The section list lives in the sidebar, which is already on screen.
 */
export default function SettingsLoading() {
  return (
    <RouteSkeleton>
      <div className="min-w-0 space-y-4">
        <div className="mb-5 border-b border-border pb-4">
          <Skeleton className="h-7 w-40" />
          <Skeleton className="mt-2 w-72 max-w-full" />
        </div>
        <div className="min-w-0 rounded-2xl border border-border bg-card">
          <div className="flex flex-col gap-5 p-4 sm:px-6">
            {Array.from({ length: 4 }, (_, index) => (
              <div
                key={index}
                className="flex flex-col gap-2 border-b border-border pb-5 last:border-0"
              >
                <Skeleton className="h-4 w-32" />
                <Skeleton className="w-72 max-w-full" />
                <Skeleton className="h-10" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </RouteSkeleton>
  );
}
