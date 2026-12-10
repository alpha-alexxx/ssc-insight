import { Skeleton } from "@/components/skeleton";

/** Brand on the left, task on the right, inside the same inset auth stage. */
export function AuthLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background" aria-busy="true">
      <span className="sr-only" role="status">
        Loading account access…
      </span>
      <header className="flex items-center justify-between px-5 py-4 sm:px-8">
        <Skeleton width={112} height={28} />
        <Skeleton shape="circle" width={32} />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-10 sm:px-8">
        <div className="w-full max-w-md md:max-w-5xl xl:max-w-6xl">
          <Skeleton className="mb-3 h-3 w-48 md:hidden" />
          <div className="grid items-stretch gap-4 md:grid-cols-[1.04fr_1fr] lg:gap-5">
            <div className="hidden min-w-0 flex-col justify-between rounded-2xl bg-primary/10 p-8 md:flex md:min-h-[34rem] lg:min-h-[38rem]">
              <div>
                <Skeleton className="h-4 w-36" />
                <Skeleton className="mt-5 h-9 w-64" />
                <Skeleton className="mt-3 w-52" />
              </div>
              <Skeleton shape="block" className="h-64" />
              <Skeleton className="w-44" />
            </div>
            <div className="flex min-w-0 flex-col justify-center rounded-2xl border border-border bg-card p-6 sm:p-10 md:min-h-[34rem] lg:min-h-[38rem]">
              <Skeleton className="h-8 w-48" />
              <Skeleton className="mb-7 mt-3 w-64" />
              <Skeleton className="h-11" />
              <Skeleton className="my-5 h-3 w-24 self-center" />
              <div className="flex flex-col gap-4">
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
                <Skeleton className="h-11" />
              </div>
              <Skeleton className="mt-5 w-48 self-center" />
            </div>
          </div>
        </div>
      </main>
      <footer className="mt-auto flex justify-center px-4 pb-6 sm:px-8">
        <Skeleton className="w-64" />
      </footer>
    </div>
  );
}
