import { Skeleton } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <div
      className="mx-auto w-full max-w-[1216px] space-y-6 overflow-hidden p-4 md:px-10"
      aria-label="Loading journal"
      role="status"
    >
      <Skeleton className="h-8 w-28" />
      <Skeleton className="h-9 w-44" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[1, 2, 3, 4].map((index) => (
          <Skeleton key={index} className="h-32 md:h-44" />
        ))}
      </div>
      <Skeleton className="h-64" />
    </div>
  );
}
