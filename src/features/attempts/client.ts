"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type { PatternShape } from "@/features/attempts/domain";
import { savedAttemptSchemaFor, type AttemptToSave } from "./contracts";
import { attemptKeys, invalidateAttemptQueries } from "./queries";

export type SaveAttemptVariables = {
  attemptId?: string;
  input: AttemptToSave;
  pattern: PatternShape;
};

/**
 * Validate the response before it enters the query cache.
 *
 * `api()` owns transport and error classification. This boundary adds the
 * feature's success contract, then invalidates every attempt projection after
 * the server has committed the write. The mutation settles only after those
 * refetches finish, so callers can safely announce that progress is current.
 */
export async function saveAttemptRequest(variables: SaveAttemptVariables) {
  const { attemptId, input, pattern } = variables;
  const result = await api<unknown>(`/api/mock-attempts${attemptId ? `/${attemptId}` : ""}`, {
    method: attemptId ? "PUT" : "POST",
    body: JSON.stringify(input),
  });
  return savedAttemptSchemaFor(pattern).parse(result);
}

export function useSaveAttempt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: saveAttemptRequest,
    onSuccess: async (attempt) => {
      queryClient.setQueryData(attemptKeys.detail(attempt.id), attempt);
      await invalidateAttemptQueries(queryClient);
    },
  });
}
