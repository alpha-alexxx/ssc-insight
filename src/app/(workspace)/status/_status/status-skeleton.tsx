import { Skeleton } from "@/components/skeleton";

export function StatusHistorySkeleton() {
  return (
    <div role="status" aria-label="Loading recorded availability" className="rounded-[var(--radius-panel)] border border-border bg-background px-4 py-4" aria-busy="true">
            <Skeleton width={180} height={20} />
            <div className="mt-5 divide-y divide-border">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton width={128} height={16} />
                    <Skeleton width={84} height={14} />
                  </div>
                  <Skeleton className="max-w-full" height={32} />
                </div>
              ))}
            </div>
          </div>
  );
}
