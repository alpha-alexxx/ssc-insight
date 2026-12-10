import { Skeleton } from "@/components/skeleton";

/** The public landing's navigation, split hero and example reading strip. */
export default function LandingLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground" aria-busy="true">
      <span role="status" className="sr-only">
        Loading SSC Insight…
      </span>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Skeleton className="h-7 w-32" />
        <div className="flex gap-2">
          <Skeleton className="h-9 w-20" />
          <Skeleton className="h-9 w-24" />
        </div>
      </div>
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-14 pt-12 sm:px-8 lg:grid-cols-[minmax(0,1.06fr)_minmax(0,0.94fr)] lg:pb-20 lg:pt-16">
        <div className="min-w-0">
          <Skeleton className="h-7 w-56" />
          <Skeleton className="mt-6 h-10 w-80" />
          <Skeleton className="mt-2 h-10" />
          <div className="mt-6 flex flex-col gap-2">
            <Skeleton className="w-96" />
            <Skeleton className="w-80" />
            <Skeleton className="w-60" />
          </div>
          <div className="mt-7 flex flex-wrap gap-3">
            <Skeleton className="h-11 w-36" />
            <Skeleton className="h-11 w-52" />
          </div>
        </div>
        <Skeleton shape="block" className="h-80 rounded-2xl lg:h-96" />
      </div>
      <div className="mx-auto grid max-w-6xl grid-cols-3 gap-4 px-5 sm:px-8">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-24 rounded-xl" />
        ))}
      </div>
    </div>
  );
}
