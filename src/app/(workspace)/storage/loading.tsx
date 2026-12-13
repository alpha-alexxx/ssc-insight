import { Skeleton } from "@/components/skeleton";

export default function FilesLoading() {
  return (
    <div
      className="flex min-h-0 flex-1 overflow-hidden bg-card"
      aria-busy="true"
      aria-label="Loading your cloud files"
    >
      <div className="min-w-0 flex-1 space-y-5 bg-foreground/[0.035] px-3 pt-5 sm:px-5 lg:px-6">
        <div className="flex items-center justify-between">
          <Skeleton shape="block" width={120} height={24} />
          <Skeleton shape="block" width={126} height={32} />
        </div>
        <div className="hidden grid-cols-4 gap-3 md:grid">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} shape="block" height={132} className="rounded-xl" />
          ))}
        </div>
        <div className="hidden grid-cols-2 gap-2 md:grid lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} shape="block" height={56} className="rounded-xl" />
          ))}
        </div>
        <Skeleton shape="block" height={36} />
        <Skeleton shape="block" height={420} className="rounded-xl" />
      </div>
      <div className="hidden w-[clamp(300px,23vw,340px)] space-y-4 border-l border-border p-4 xl:block">
        <Skeleton shape="block" height={32} width={100} />
        <Skeleton shape="block" height={320} className="rounded-xl" />
        <Skeleton shape="block" height={320} className="rounded-xl" />
      </div>
    </div>
  );
}
