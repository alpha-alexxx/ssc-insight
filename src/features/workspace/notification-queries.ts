import { queryOptions } from "@tanstack/react-query";
import { api } from "@/platform/http/browser-api-client";
import type {
  NotificationCenter,
  NotificationMutation,
} from "@/features/workspace/notifications-types";

export const notificationKeys = {
  all: ["workspace-notifications"] as const,
};

export const notificationQueryOptions = queryOptions({
  queryKey: notificationKeys.all,
  staleTime: 15_000,
  gcTime: 5 * 60_000,
  refetchOnWindowFocus: true,
  queryFn: ({ signal }) => api<NotificationCenter>("/api/notifications", { signal }),
});

export function mutateNotification(input: NotificationMutation) {
  return api<NotificationCenter>("/api/notifications", {
    method: "PATCH",
    body: JSON.stringify(input),
  });
}
