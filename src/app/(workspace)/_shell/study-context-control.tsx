"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DropdownMenu, type MenuEntry } from "@/components/ui/dropdown-menu";
import { useExamScope } from "@/features/exams/client/use-exam-scope";
import { PlainIcon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-stack";
import { analyticsKeys } from "@/features/analytics/queries";
import { attemptKeys } from "@/features/attempts/queries";
import { examsKeys, putScopeRequest } from "@/features/exams/queries";
import { cn } from "@/components/ui/class-names";

/**
 * The page-level owner of exam/tier context. It stays beside records and
 * analysis, where changing it has visible consequences, while exam and tier
 * management continue to live in Settings.
 */
export function StudyContextControl({ className }: { className?: string }) {
  const scope = useExamScope();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [switching, setSwitching] = useState(false);

  const exams = scope.exams;
  const activeKey = exams ? `${scope.activeExamId}:${scope.activeTierId}` : "";
  const activeLabel = exams
    ? scope.examLabel(scope.activeExamId, scope.activeTierId)
    : "Choose exam and tier";

  const switchContext = async (examId: string, tierId: string) => {
    if (!exams || switching || `${examId}:${tierId}` === activeKey) return;
    setSwitching(true);
    try {
      const fresh = await putScopeRequest({
        activeExamId: examId,
        activeTierId: tierId,
        enabledTiers: exams.enabledTiers,
      });
      queryClient.setQueryData(examsKeys.current(), fresh);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: attemptKeys.all }),
        queryClient.invalidateQueries({ queryKey: analyticsKeys.all }),
      ]);
      setOpen(false);
    } catch {
      toast.error("Could not change exam and tier", {
        description: "Your current context is unchanged. Try again.",
      });
    } finally {
      setSwitching(false);
    }
  };

  const entries =
    exams?.enabledTiers.flatMap((key) => {
      const separator = key.indexOf(":");
      if (separator <= 0) return [];
      const examId = key.slice(0, separator);
      const tierId = key.slice(separator + 1);
      return [{ examId, tierId, key, label: scope.examLabel(examId, tierId) }];
    }) ?? [];

  const items: MenuEntry[] = exams
    ? [
        { type: "label", label: "Exam and tier" },
        ...(entries.length
          ? (entries.map((entry) => ({
              type: "checkbox" as const,
              id: entry.key,
              label: entry.label,
              checked: entry.key === activeKey,
              disabled: switching,
              onCheckedChange: () => void switchContext(entry.examId, entry.tierId),
            })) satisfies MenuEntry[])
          : [
              {
                type: "item",
                id: "choose-exams",
                label: "Choose an exam in Settings",
                onSelect: () => router.push("/settings?section=exams"),
              } satisfies MenuEntry,
            ]),
        { type: "separator" },
        {
          type: "item",
          id: "manage-context",
          label: "Manage exams and tiers",
          icon: <PlainIcon name="settings" size={14} />,
          onSelect: () => router.push("/settings?section=exams"),
        },
      ]
    : [
        {
          type: "item",
          id: "loading-context",
          label: "Loading exam and tier…",
          disabled: true,
        },
      ];

  return (
    <DropdownMenu
      trigger={
        <button
          type="button"
          disabled={!exams || switching}
          aria-label={`Change exam and tier. Current context: ${activeLabel}`}
          className={cn(
            "focus-ring inline-flex h-8 max-w-full items-center gap-related rounded-[var(--radius-control)] border border-border bg-background px-related text-xs font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-60 motion-reduce:transition-none",
            className,
          )}
        >
          <PlainIcon name="book" size={14} tone="primary" />
          <span className="min-w-0 truncate">{activeLabel}</span>
          <PlainIcon
            name={switching ? "rotateCcw" : "chevronsUpDown"}
            size={13}
            tone="current"
            className="shrink-0 text-muted-foreground"
          />
        </button>
      }
      items={items}
      open={open}
      onOpenChange={setOpen}
      align="end"
      minWidth={248}
      label="Exam and tier"
    />
  );
}
