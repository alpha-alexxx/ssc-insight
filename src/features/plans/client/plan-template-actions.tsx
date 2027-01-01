"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { toast } from "@/components/ui/toast-stack";
import { scheduleTemplatePrompt, type ScheduleTemplateFormat } from "@/features/plans/templates";

/**
 * The browser half of the templates: pick one reply format and copy the
 * paste-ready prompt for another AI chat. The prompt asks for a file in that
 * format, so the PDF can be extracted somewhere else and only polished here.
 */

const FORMATS: { value: ScheduleTemplateFormat; label: string }[] = [
  { value: "json", label: "JSON" },
  { value: "csv", label: "CSV" },
  { value: "xlsx", label: "XLSX" },
];

export async function copyScheduleTemplatePrompt(
  format: ScheduleTemplateFormat = "json",
): Promise<void> {
  const label = FORMATS.find((entry) => entry.value === format)?.label ?? "JSON";
  try {
    await navigator.clipboard.writeText(scheduleTemplatePrompt(format));
    toast.success("Prompt copied", {
      description: `Paste it with your PDF into any AI chat; it asks for a ${label} file, then drop that file here.`,
    });
  } catch {
    toast.error("Couldn't copy the prompt", {
      description: "Your browser refused clipboard access — allow it for this site and try again.",
    });
  }
}

/** Radio format picker plus the one copy-prompt action. */
export function PlanTemplateActions({ showLabel = true }: { showLabel?: boolean }) {
  const [format, setFormat] = useState<ScheduleTemplateFormat>("json");

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showLabel ? (
        <span className="text-xs font-medium text-muted-foreground">AI prompt format</span>
      ) : null}
      <SegmentedControl
        label="AI prompt format"
        size="sm"
        options={FORMATS}
        value={format}
        onValueChange={(value) => setFormat(value as ScheduleTemplateFormat)}
      />
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void copyScheduleTemplatePrompt(format)}
      >
        <PlainIcon name="copy" size={13} /> Copy AI prompt
      </Button>
    </div>
  );
}
