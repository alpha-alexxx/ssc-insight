import { Skeleton } from "@/components/ui/skeleton";

/** Shared-file identity, preview and provenance use the same 720px surface. */
export default function SharedFileLoading() {
  return (
    <main
      className="flex min-h-screen items-center justify-center bg-secondary/40 px-4 py-10 sm:px-6"
      aria-busy="true"
    >
      <span role="status" className="sr-only">
        Loading shared file…
      </span>
      <section className="w-full max-w-[720px] overflow-hidden rounded-2xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3.5">
            <Skeleton className="size-11 shrink-0 rounded-xl" />
            <div className="min-w-0 flex-1">
              <Skeleton className="h-5 w-64" />
              <Skeleton className="mt-2 w-40" />
            </div>
          </div>
          <Skeleton className="h-9 w-28" />
        </div>
        <div className="p-5 sm:p-6">
          <Skeleton shape="block" className="h-72 sm:h-96" />
        </div>
        <div className="border-t border-border bg-muted/30 px-5 py-3 sm:px-6">
          <Skeleton className="w-64" />
        </div>
      </section>
    </main>
  );
}
