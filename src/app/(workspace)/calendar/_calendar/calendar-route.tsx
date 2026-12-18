"use client";
import { useRouter } from "next/navigation";
import { usePlanData } from "@/features/study-plan/client/use-plan-data";
import { usePlansData } from "@/features/plans/client/use-plans-data";
import { useAllAttempts } from "@/features/analytics/client";
import { useUiStore } from "@/stores/ui-store";
import { CalendarView } from "./calendar-view";

/**
 * Client shell for `/calendar`.
 *
 * The calendar is a unified ledger over four layers — the built-in study plan's
 * assignments, the user's own plans, personal dated tasks, and logged attempts.
 * Attempts come from the shared query; the built-in plan and the personal tasks
 * come from `usePlanData`; the user's plans come from `usePlansData`. Each is
 * one cache entry, so a tick anywhere lands everywhere.
 */
export function CalendarRoute() {
  const router = useRouter();
  const planApi = usePlanData();
  const plansApi = usePlansData();
  const attempts = useAllAttempts();
  const setPlannerDate = useUiStore((s) => s.setPlannerDate);

  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <CalendarView
        planApi={planApi}
        plansApi={plansApi}
        attempts={attempts}
        onAddMock={(date, task, returnTo) => {
          setPlannerDate(date);
          const params = new URLSearchParams({
            date,
            returnTo: returnTo ?? `/plan/${date}`,
          });
          if (task) params.set("name", task.name);
          router.push(`/add?${params.toString()}`);
        }}
        onOpenAttempt={(attempt) => useUiStore.getState().openAttempt(attempt.id)}
        onOpenPlans={() => router.push("/plans")}
        onSelectedDateChange={setPlannerDate}
      />
    </div>
  );
}
