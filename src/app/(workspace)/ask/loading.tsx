import { Skeleton } from "@/components/ui/skeleton";

/** The same bounded reading column and bottom dock as the resolved chat. */
export default function AskLoading() {
  return (
    <div
      aria-busy="true"
      className="-my-4 flex h-[calc(100svh-3.5rem)] min-h-0 flex-col gap-2 pt-3 md:-my-5 md:pt-4"
    >
      <span role="status" className="sr-only">
        Loading AI workspace
      </span>
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-border py-2">
        <div className="flex flex-col gap-2">
          <Skeleton width={120} height={22} />
          <Skeleton width={76} height={12} />
        </div>
        <div className="flex gap-2">
          <Skeleton shape="circle" width={36} />
          <Skeleton shape="circle" width={36} />
        </div>
      </div>
      <div className="mx-auto flex min-h-0 w-full max-w-[46rem] flex-1 flex-col justify-center gap-4 px-3 sm:px-6">
        <Skeleton width="38%" height={20} />
        <Skeleton width="65%" height={13} />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} shape="block" height={58} />
          ))}
        </div>
      </div>
      <div className="shrink-0 px-3 pb-[calc(20px+env(safe-area-inset-bottom,0px))] sm:px-6">
        <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-2">
          <Skeleton width={180} height={12} />
          <div className="flex flex-col gap-5 rounded-2xl border border-border p-3">
            <Skeleton width="50%" height={15} />
            <div className="flex items-center justify-between gap-3">
              <Skeleton width={148} height={28} />
              <Skeleton shape="circle" width={32} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
