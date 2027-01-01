"use client";
import { useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/components/ui/toast-stack";
import {
  appendPlanItemsRequest,
  createPlanRequest,
  deletePlanItemRequest,
  deletePlanRequest,
  planCollectionKeys,
  plansQueryOptions,
  updatePlanItemRequest,
  updatePlanRequest,
  type PlanCreateRequest,
  type PlanItemCreateInput,
  type PlanItemPatchInput,
} from "@/features/plans/queries";
import { sortPlanItems, type PlanView } from "@/features/plans/domain";
import { invalidateWorkspaceSummary } from "@/features/workspace/summary-queries";

/** Stable identity while the query is pending — see EMPTY_ATTEMPTS. */
const EMPTY_PLANS: PlanView[] = [];

/**
 * Client owner of user-plan state (the calendar's "Schedules" layer).
 *
 * The plan collection is one TanStack query. An item completion toggle applies
 * optimistically and rolls back on failure, because ticking is the hot path —
 * it must move the day ring and the heatmap without a round-trip. Structural
 * writes (create, append, rename, delete) invalidate instead: they change the
 * shape of the payload, so the server's own answer is the right source.
 */
function patchItemInPlans(
  plans: readonly PlanView[],
  planId: string,
  itemId: string,
  patch: PlanItemPatchInput,
): PlanView[] {
  return plans.map((plan) =>
    plan.id === planId
      ? {
          ...plan,
          items: sortPlanItems(
            plan.items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
          ),
        }
      : plan,
  );
}

export function usePlansData() {
  const queryClient = useQueryClient();
  const query = useQuery(plansQueryOptions);
  const plans = query.data ?? EMPTY_PLANS;

  const refresh = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: planCollectionKeys.all }),
      invalidateWorkspaceSummary(queryClient),
    ]);
  }, [queryClient]);

  const updateItemMut = useMutation({
    mutationFn: ({
      planId,
      itemId,
      patch,
    }: {
      planId: string;
      itemId: string;
      patch: PlanItemPatchInput;
    }) => updatePlanItemRequest(planId, itemId, patch),
    onMutate: async (vars) => {
      await queryClient.cancelQueries({ queryKey: planCollectionKeys.all });
      const previous = queryClient.getQueryData<PlanView[]>(planCollectionKeys.current());
      queryClient.setQueryData<PlanView[]>(planCollectionKeys.current(), (prev) =>
        prev ? patchItemInPlans(prev, vars.planId, vars.itemId, vars.patch) : prev,
      );
      return { previous };
    },
    onError: (error: unknown, _vars, context) => {
      if (context?.previous)
        queryClient.setQueryData(planCollectionKeys.current(), context.previous);
      toast.error("Couldn't update the plan item", {
        description: error instanceof Error ? error.message : "Couldn't save. Refreshing the list.",
      });
      void queryClient.invalidateQueries({ queryKey: planCollectionKeys.all });
    },
  });

  const updateItem = useCallback(
    async (planId: string, itemId: string, patch: PlanItemPatchInput) => {
      try {
        await updateItemMut.mutateAsync({ planId, itemId, patch });
        return true;
      } catch {
        // Already surfaced by onError.
        return false;
      }
    },
    [updateItemMut],
  );

  const createPlan = useCallback(
    async (input: PlanCreateRequest) => {
      const plan = await createPlanRequest(input);
      await refresh();
      return plan;
    },
    [refresh],
  );

  const appendItems = useCallback(
    async (planId: string, items: PlanItemCreateInput[]) => {
      const plan = await appendPlanItemsRequest(planId, items);
      await refresh();
      return plan;
    },
    [refresh],
  );

  const renamePlan = useCallback(
    async (planId: string, patch: { title?: string; notes?: string | null }) => {
      const plan = await updatePlanRequest(planId, patch);
      await refresh();
      return plan;
    },
    [refresh],
  );

  const deletePlan = useCallback(
    async (planId: string) => {
      await deletePlanRequest(planId);
      await refresh();
    },
    [refresh],
  );

  const deleteItem = useCallback(
    async (planId: string, itemId: string) => {
      await deletePlanItemRequest(planId, itemId);
      await refresh();
    },
    [refresh],
  );

  return {
    plans,
    loading: query.isPending,
    error: query.error?.message ?? "",
    refresh,
    updateItem,
    createPlan,
    appendItems,
    renamePlan,
    deletePlan,
    deleteItem,
  };
}

export type PlansDataApi = ReturnType<typeof usePlansData>;
