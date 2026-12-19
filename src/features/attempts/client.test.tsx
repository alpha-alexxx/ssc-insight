// @vitest-environment jsdom

import { createElement, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { T2 } from "../../../tests/fixtures/exam";
import type { Attempt, AttemptInput } from "@/features/attempts/domain";
import { useSaveAttempt } from "./client";
import { attemptKeys } from "./queries";

const attemptId = "fd3841ca-196e-4c0a-a4a4-0f6d14e0a313";
const input: AttemptInput = {
  name: "Weekend practice",
  platform: "Testbook",
  completedAt: "2026-12-18T05:30:00.000Z",
  type: "full",
  examId: T2.examId,
  tierId: T2.tierId,
  marking: T2.marking,
  subjects: T2.subjects.map((subject) => ({
    subjectId: subject.subjectId,
    questions: subject.questions,
    correct: subject.questions,
    incorrect: 0,
    qualifying: subject.qualifying,
  })),
  notes: "",
  source: "manual",
};

const saved: Attempt = {
  ...input,
  id: attemptId,
  createdAt: "2026-12-18T06:00:00.000Z",
  updatedAt: "2026-12-18T06:00:00.000Z",
  schemaVersion: 2,
};

let received: unknown;
const server = setupServer(
  http.post("*/api/mock-attempts", async ({ request }) => {
    received = await request.json();
    return HttpResponse.json({ data: saved });
  }),
);

beforeAll(() => server.listen());
afterEach(() => {
  received = undefined;
  server.resetHandlers();
});
afterAll(() => server.close());

describe("useSaveAttempt", () => {
  it("submits the validated input, stores the returned record, and refreshes attempt projections", async () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const oldDetail = { ...saved, name: "Before save" };
    queryClient.setQueryData(attemptKeys.detail(attemptId), oldDetail);
    queryClient.setQueryData(attemptKeys.full(), [oldDetail]);

    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useSaveAttempt(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync({ input, pattern: T2 });
    });

    expect(received).toEqual(input);
    expect(queryClient.getQueryData(attemptKeys.detail(attemptId))).toEqual(saved);
    expect(queryClient.getQueryState(attemptKeys.full())?.isInvalidated).toBe(true);
  });

  it("rejects a success-shaped response that does not satisfy the saved-attempt contract", async () => {
    server.use(
      http.post("*/api/mock-attempts", () => HttpResponse.json({ data: { id: attemptId } })),
    );
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    queryClient.setQueryData(attemptKeys.full(), [saved]);
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const { result } = renderHook(() => useSaveAttempt(), { wrapper });

    await expect(
      act(async () => {
        await result.current.mutateAsync({ input, pattern: T2 });
      }),
    ).rejects.toThrow();
    expect(queryClient.getQueryState(attemptKeys.full())?.isInvalidated).toBe(false);
  });
});
