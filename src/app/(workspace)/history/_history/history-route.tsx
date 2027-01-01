"use client";
import { useCallback, useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { useUiStore } from "@/stores/ui-store";
import { useQuery } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/page-header";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { StudyContextControl } from "@/app/(workspace)/_shell/study-context-control";
import { useFiltersState } from "@/features/attempts/client/use-attempt-filters";
import { useAnalyticsData } from "@/features/analytics/client";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import { attemptListQueryOptions } from "@/features/attempts/queries";
import { useDebouncedValue } from "@/components/ui/hooks/use-debounced-value";
import type { Filters } from "@/features/attempts/domain";
import type { HistoryFilterContext } from "@/features/attempts/client/filter-bar-adapter";
import { HistoryFilterBand } from "./history-filter-band";
import { HistoryPanel } from "./history-panel";

/**
 * Client shell for `/history`: the header, the Hairline filter band and the
 * paged record list. The list query is seeded by the page's server prefetch
 * under the same key, so the first paint contains the first page.
 *
 * Every filter write goes through the URL-backed `useFiltersState` hook: the
 * band translates chips into the flat `Filters` contract, the hook mirrors it
 * with `history.replaceState`, and the list query key follows. Search remains
 * its own field beside the bar with the unified two-character gate and 350 ms
 * debounce.
 */
export function HistoryRoute() {
  const router = useRouter();
  const {
    filters,
    page,
    pageSize,
    sort,
    dir,
    updateFilters,
    changeFilter,
    setPage,
    setPageSize,
    changeSort,
  } = useFiltersState();
  const examScope = useExamScope();
  const { allAttempts } = useAnalyticsData({
    scope: "full",
    filters,
    // Analytics is not rendered here; the attempt list carries its own KPIs.
    enabled: false,
  });

  // The unified 350ms search debounce: a one-character query is too broad to
  // fetch, so it holds until the second character (or clears).
  const debouncedSearch = useDebouncedValue(filters.search ?? "", 350);
  const gated = useMemo(
    () => ({
      ...filters,
      search: debouncedSearch.length >= 2 ? debouncedSearch : "",
    }),
    [filters, debouncedSearch],
  );

  const list = useQuery(
    attemptListQueryOptions({
      filters: gated,
      page,
      pageSize,
      sort,
      dir,
      withStats: true,
    }),
  );

  // A filter/sort/page-size change can leave the page past the end of the new
  // result set; clamp once the server answers.
  useEffect(() => {
    if (list.data && page > list.data.pageCount) setPage(list.data.pageCount);
  }, [list.data, page, setPage]);

  const platforms = useMemo(
    () => [...new Set(allAttempts.map((a) => a.platform))].sort(),
    [allAttempts],
  );

  // The bar's tier options come from the active exam's catalog. Custom exams
  // are resolved too so a custom-exam reader gets the same chip.
  const tiers = useMemo(() => {
    const activeBuiltIn = examScope.exams?.builtIn.find(
      (exam) => exam.id === examScope.activeExamId,
    );
    if (activeBuiltIn)
      return activeBuiltIn.tiers.map((tier) => ({ id: tier.id, label: tier.label }));
    const activeCustom = examScope.exams?.customExams.find(
      (exam) => exam.id === examScope.activeExamId,
    );
    return (activeCustom?.tiers ?? []).map((tier) => ({ id: tier.id, label: tier.label }));
  }, [examScope.exams, examScope.activeExamId]);

  const filterContext = useMemo<HistoryFilterContext>(
    () => ({ platforms, tiers }),
    [platforms, tiers],
  );

  const handleFiltersChange = useCallback(
    (next: Filters) => updateFilters(() => next),
    [updateFilters],
  );
  const handleSearch = useCallback(
    (value: string) => changeFilter("search", value),
    [changeFilter],
  );
  // Clearing is ONE click: the bar chips, the date range and the search reset
  // together, which is also the filtered-empty state's action.
  const clearAll = useCallback(() => updateFilters(() => ({ type: "all" })), [updateFilters]);

  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <PageHeader
        title="Mock history"
        description="Every saved result with its actual attempt date, score, and details."
        actions={
          <>
            <StudyContextControl />
            <Button
              size="sm"
              onClick={() => router.push("/add")}
              icon={<PlainIcon name="plus" size={14} />}
            >
              Add mock
            </Button>
          </>
        }
      />
      <HistoryPanel
        data={list.data}
        isFetching={list.isFetching}
        error={list.isError ? list.error : null}
        onRetry={() => void list.refetch()}
        onResetFilters={clearAll}
        sort={{ key: sort, dir }}
        onSort={changeSort}
        onPageChange={setPage}
        onPageSizeChange={setPageSize}
        onOpen={(attempt) => useUiStore.getState().openAttempt(attempt.id)}
        onAdd={() => router.push("/add")}
        // A comparison is a place: send the record to /compare with its id
        // selected, and let that page own its own selection state.
        onCompare={(attempt) => router.push(`/compare?ids=${attempt.id}`)}
        accountTotal={allAttempts.length}
        band={
          <HistoryFilterBand
            filters={filters}
            onFiltersChange={handleFiltersChange}
            search={filters.search ?? ""}
            onSearch={handleSearch}
            onClearAll={clearAll}
            context={filterContext}
            count={list.data?.total}
            total={allAttempts.length}
          />
        }
      />
    </div>
  );
}
