"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { toast } from "@/components/ui/toast-stack";
import {
  SCHEDULE_TEMPLATE_FILES,
  scheduleTemplateCsv,
  scheduleTemplateJson,
  scheduleTemplatePrompt,
  scheduleTemplateXlsx,
  type ScheduleTemplateFormat,
} from "@/features/plans/templates";

/**
 * The browser half of the templates: download a blank-shape file (JSON, CSV or
 * XLSX) and copy the paste-ready prompt for another AI chat. Both exist so the
 * PDF can be extracted somewhere else and only polished here.
 */

function saveFile(content: string | Uint8Array, name: string, mime: string): void {
  const blob = new Blob([content as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export async function downloadScheduleTemplate(format: ScheduleTemplateFormat): Promise<void> {
  const file = SCHEDULE_TEMPLATE_FILES[format];
  if (format === "json") {
    saveFile(scheduleTemplateJson(), file.name, file.mime);
    return;
  }
  if (format === "csv") {
    saveFile(scheduleTemplateCsv(), file.name, file.mime);
    return;
  }
  saveFile(await scheduleTemplateXlsx(), file.name, file.mime);
}

export async function copyScheduleTemplatePrompt(): Promise<void> {
  try {
    await navigator.clipboard.writeText(scheduleTemplatePrompt());
    toast.success("Prompt copied", {
      description:
        "Paste it with your PDF into any AI chat, then drop the JSON, CSV or XLSX it returns here.",
    });
  } catch {
    toast.error("Couldn't copy the prompt", {
      description: "Your browser refused clipboard access — download a JSON template instead.",
    });
  }
}

/** Download one template and report the outcome, for menu items that cannot
 * show a spinner of their own. */
export async function downloadTemplateWithToast(format: ScheduleTemplateFormat): Promise<boolean> {
  try {
    await downloadScheduleTemplate(format);
    toast.success(`${SCHEDULE_TEMPLATE_FILES[format].label} downloaded`, {
      description: "Fill it from your PDF, or let another AI do it — then import it here.",
    });
    return true;
  } catch {
    toast.error("Couldn't build that template", {
      description: "Try another format, or create the schedule by hand.",
    });
    return false;
  }
}

/** Inline row of template downloads plus the prompt copy button. */
export function PlanTemplateActions({ showLabel = true }: { showLabel?: boolean }) {
  const [busy, setBusy] = useState<ScheduleTemplateFormat | null>(null);

  const download = async (format: ScheduleTemplateFormat) => {
    setBusy(format);
    try {
      await downloadTemplateWithToast(format);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      {showLabel ? (
        <span className="text-xs font-medium text-muted-foreground">Templates</span>
      ) : null}
      {(["json", "csv", "xlsx"] as const).map((format) => (
        <Button
          key={format}
          type="button"
          variant="outline"
          size="sm"
          loading={busy === format}
          disabled={busy !== null && busy !== format}
          aria-label={`Download the ${format.toUpperCase()} template`}
          onClick={() => void download(format)}
        >
          <PlainIcon name="download" size={13} /> {format.toUpperCase()}
        </Button>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={() => void copyScheduleTemplatePrompt()}
      >
        <PlainIcon name="copy" size={13} /> Copy AI prompt
      </Button>
    </div>
  );
}
