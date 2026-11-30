"use client";
import { useRouter } from "next/navigation";
import { usePlansData } from "@/components/use-plans-data";
import { PlansView } from "./plans-view";

/**
 * Client shell for `/plans`.
 *
 * One data owner (`usePlansData`) feeds the table, the item editor and the
 * import dialog, and it is the same cache entry the calendar reads — so a plan
 * imported here appears on the calendar without a refetch.
 */
export function PlansRoute() {
  const router = useRouter();
  const plansApi = usePlansData();
  return (
    <div className="mx-auto w-full max-w-[1200px]">
      <PlansView
        plansApi={plansApi}
        onOpenCalendar={(date) =>
          router.push(date ? `/calendar?date=${date}` : "/calendar")
        }
      />
    </div>
  );
}
