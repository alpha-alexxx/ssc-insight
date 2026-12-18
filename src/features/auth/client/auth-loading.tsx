import { Skeleton } from "@/components/ui/skeleton";
import type { Task } from "@/features/auth/client/transition";

export function AuthLoading({ task }: { task: Task }) {
  const count = task === "reset" ? 1 : task === "sign-up" ? 3 : 2;
  return (
    <div aria-busy="true" className="oz-fields">
      <span role="status" className="sr-only">
        Loading account access…
      </span>
      <Skeleton height={36} width="48%" />
      <Skeleton width="76%" />
      {task !== "reset" && (
        <>
          <Skeleton shape="block" height={46} />
          <Skeleton width="40%" className="mx-auto" />
        </>
      )}
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="grid gap-related">
          <Skeleton width="24%" />
          <Skeleton shape="block" height={44} />
        </div>
      ))}
      <Skeleton shape="block" height={46} />
      <Skeleton width="68%" className="mx-auto" />
    </div>
  );
}
