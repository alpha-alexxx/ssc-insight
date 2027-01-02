// @vitest-environment jsdom

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { ExamsResponse, TargetEditInput } from "@/features/exams/queries";
import { SettingsGuardProvider, useSettingsGuard } from "@/features/settings/client/settings-guard";

const { patchTargetsRequest } = vi.hoisted(() => ({ patchTargetsRequest: vi.fn() }));
vi.mock("@/features/exams/queries", async (original) => ({
  ...(await original<object>()),
  patchTargetsRequest,
}));
vi.mock("@/features/exams/client/use-exam-scope", () => ({
  useExamScope: () => {
    const { data } = useQuery<ExamsResponse>({
      queryKey: examsKeys.current(),
      queryFn: () => Promise.reject(new Error("no network in this test")),
      enabled: false,
    });
    return { exams: data, activeTarget: null };
  },
}));

import { examsKeys } from "@/features/exams/queries";
import { TargetsPanel } from "./targets-panel";

const SIGNATURE = "m:quant25,ga25|q:|mk:2/0.5";

function exams(one: number | null, two: number | null): ExamsResponse {
  const target = (marks: number | null) => ({
    marks,
    maxScore: 200,
    signature: SIGNATURE,
    source: "override",
    inheritedFromTierKey: null,
    outOfRange: false,
  });
  return {
    builtIn: [],
    customExams: [
      {
        id: "mine",
        name: "My exam",
        tiers: [
          { id: "one", label: "One" },
          { id: "two", label: "Two" },
        ],
      },
    ],
    activeExamId: "mine",
    activeTierId: "one",
    enabledTiers: ["mine:one", "mine:two"],
    resolvedTargets: { "mine:one": target(one), "mine:two": target(two) },
    percentiles: {},
    targetPeers: { [SIGNATURE]: ["mine:one", "mine:two"] },
  } as unknown as ExamsResponse;
}

function Bar() {
  const draft = useSettingsGuard().activeDraft;
  return (
    <>
      <output>{draft?.isDirty ? "unsaved" : "saved"}</output>
      <button onClick={() => void draft?.save()}>save all</button>
      <button onClick={() => draft?.reset()}>discard</button>
    </>
  );
}

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(examsKeys.current(), exams(100, 110));
  render(
    <QueryClientProvider client={client}>
      <SettingsGuardProvider section="targets" onSectionChange={() => {}}>
        <TargetsPanel busy={false} />
        <Bar />
      </SettingsGuardProvider>
    </QueryClientProvider>,
  );
  const first = screen.getByLabelText("Target marks for My exam · One");
  const second = screen.getByLabelText("Target marks for My exam · Two");
  return { first: first as HTMLInputElement, second: second as HTMLInputElement };
}

afterEach(cleanup);
beforeEach(() => {
  patchTargetsRequest.mockReset();
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true, addEventListener() {}, removeEventListener() {} })),
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

it("saving one row keeps the edit waiting in another", async () => {
  patchTargetsRequest.mockResolvedValue(exams(120, 110));
  const { first, second } = show();
  fireEvent.change(first, { target: { value: "120" } });
  fireEvent.change(second, { target: { value: "130" } });

  fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]!);
  await waitFor(() => expect(patchTargetsRequest).toHaveBeenCalledTimes(1));
  await act(async () => {});

  expect(first.value).toBe("120");
  expect(second.value).toBe("130");
  expect(screen.getByText("unsaved")).toBeInTheDocument();

  patchTargetsRequest.mockResolvedValue(exams(120, 130));
  fireEvent.click(screen.getByText("save all"));
  await waitFor(() => expect(patchTargetsRequest).toHaveBeenCalledTimes(2));
  const edits = patchTargetsRequest.mock.calls[1]![0] as TargetEditInput[];
  expect(edits).toEqual([{ kind: "override", tierKey: "mine:two", marks: 130 }]);
  await waitFor(() => expect(screen.getByText("saved")).toBeInTheDocument());
});

it("discard puts every row back to what is saved", async () => {
  const { first, second } = show();
  fireEvent.change(first, { target: { value: "120" } });
  fireEvent.change(second, { target: { value: "130" } });
  await waitFor(() => expect(screen.getByText("unsaved")).toBeInTheDocument());
  fireEvent.click(screen.getByText("discard"));
  await waitFor(() => expect(screen.getByText("saved")).toBeInTheDocument());
  expect(first.value).toBe("100");
  expect(second.value).toBe("110");
});

it("a structure default reaches the server under its own signature", async () => {
  patchTargetsRequest.mockResolvedValue(exams(150, 150));
  show();
  fireEvent.click(screen.getByRole("tab", { name: "Structure defaults" }));
  fireEvent.change(await screen.findByLabelText("Default target marks"), {
    target: { value: "150" },
  });
  await waitFor(() => expect(screen.getByText("unsaved")).toBeInTheDocument());
  fireEvent.click(screen.getByText("save all"));
  await waitFor(() =>
    expect(patchTargetsRequest).toHaveBeenCalledWith([
      { kind: "default", signature: SIGNATURE, marks: 150 },
    ]),
  );
});
