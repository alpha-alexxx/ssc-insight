export type AttentionItemKind = "overdue" | "due-today" | "target-gap";
export type ActivityOutcome = "success" | "error" | "info";

export type NotificationAttentionItem = {
  /** Stable while the underlying work remains in the same state. */
  key: string;
  kind: AttentionItemKind;
  title: string;
  detail: string;
  href: string;
  /** Personal tasks and custom plans exist across exam scopes. */
  contextLabel?: string;
};

export type NotificationActivityItem = {
  id: string;
  kind: string;
  outcome: ActivityOutcome;
  title: string;
  detail?: string;
  contextLabel?: string;
  href?: string;
  occurredAt: string;
  read: boolean;
};

export type NotificationCenter = {
  currentContext?: {
    examId: string;
    tierId: string;
    label: string;
  };
  attention: NotificationAttentionItem[];
  activity: NotificationActivityItem[];
  attentionCount: number;
  unreadActivityCount: number;
};

export type NotificationMutation =
  | { action: "mark-read"; id: string }
  | { action: "mark-all-read" }
  | { action: "dismiss"; id: string };
