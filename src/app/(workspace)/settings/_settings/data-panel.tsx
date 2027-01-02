"use client";

import { useState } from "react";
import { PanelCard } from "./_lib/panel";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { longDate } from "@/platform/format";
import type { BackupPreview, ImportMode } from "@/features/backup/backup-plan";

export type ExportKind = "json" | "csv" | "safety";

/** One download at a time: which one is running, or which one failed and why. */
export type ExportState =
  | { status: "idle" }
  | { status: "pending"; kind: ExportKind }
  | { status: "error"; kind: ExportKind; message: string };

const IDLE: ExportState = { status: "idle" };

/** Sits beside the button that failed, and repeats exactly that download. */
function ExportError({
  state,
  kind,
  disabled,
  onRetry,
}: {
  state: ExportState;
  kind: ExportKind;
  disabled: boolean;
  onRetry: () => void;
}) {
  if (state.status !== "error" || state.kind !== kind) return null;
  return (
    <div role="alert" className="flex flex-wrap items-center gap-3">
      <p className="min-w-0 flex-1 basis-52 text-sm leading-relaxed text-destructive">
        Nothing was downloaded. {state.message}
      </p>
      <Button size="sm" variant="outline" disabled={disabled} onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

/**
 * Data & backup. The JSON export is the account's whole study record — mocks
 * AND planner work — so moving accounts no longer silently loses completions,
 * notes and personal tasks. The preview states exactly what an import adds,
 * including planner rows, before anything is written.
 */
export function DataPanel({
  onDownload,
  fileInput,
  backup,
  busy,
  onOpenReplace,
  exportState = IDLE,
}: {
  onDownload: (format: "json" | "csv", includeJournal?: boolean) => void;
  fileInput: React.ReactNode;
  backup: {
    preview: BackupPreview | null;
    backupName: string;
    importMode: ImportMode;
    changeImportMode: (mode: ImportMode) => void;
    applyTarget: boolean;
    applyJournal: boolean;
    changeApplyJournal: (value: boolean) => void;
    changeApplyTarget: (apply: boolean) => void;
    safetyDownloaded: boolean;
    downloadSafetyBackup: () => Promise<void>;
    resetImport: () => void;
    commitImport: (confirmed: boolean) => Promise<void>;
  };
  busy: boolean;
  onOpenReplace: () => void;
  exportState?: ExportState;
}) {
  const { preview } = backup;
  const running = exportState.status === "pending" ? exportState.kind : null;
  const locked = busy || running !== null;
  const [includeJournal, setIncludeJournal] = useState(false);
  const settingsChange =
    preview != null && backup.applyTarget && preview.settings.available && preview.settings.changed;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <PanelCard
        title="Export"
        description="JSON restores your workspace. CSV is for a spreadsheet."
      >
        <div className="flex flex-col gap-5">
          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_auto]">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold">JSON backup</h3>
              <p className="mt-1 max-w-[70ch] text-[13px] leading-relaxed text-muted-foreground">
                Mocks and subject results, exam scope and targets, custom exams, and planner work
                including schedules, tasks, groups and notes. Email, account IDs and credentials are
                excluded.
              </p>
            </div>
            <Button
              disabled={locked}
              loading={running === "json"}
              statusLabels={{ pending: "Preparing" }}
              className="max-sm:w-full"
              icon={<PlainIcon name="download" size={15} />}
              onClick={() => onDownload("json", includeJournal)}
            >
              Download JSON backup
            </Button>
          </div>
          <ExportError
            state={exportState}
            kind="json"
            disabled={locked}
            onRetry={() => onDownload("json", includeJournal)}
          />
          <div>
            <Checkbox
              checked={includeJournal}
              onCheckedChange={setIncludeJournal}
              disabled={busy}
              label="Include private journal"
              description="Entries, moods and ratings will be readable in the JSON. Letters stay encrypted and require this app’s retained journal keys."
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div className="min-w-0 flex-1 basis-52">
              <h3 className="text-sm font-medium">CSV spreadsheet</h3>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                Mock results only. CSV cannot be imported and excludes planner work.
              </p>
            </div>
            <Button
              variant="outline"
              disabled={locked}
              loading={running === "csv"}
              statusLabels={{ pending: "Preparing" }}
              onClick={() => onDownload("csv")}
            >
              Download CSV
            </Button>
          </div>
          <ExportError
            state={exportState}
            kind="csv"
            disabled={locked}
            onRetry={() => onDownload("csv")}
          />
        </div>
      </PanelCard>

      <PanelCard title="Import" description="Preview first; nothing is written until you confirm.">
        <div className="min-w-0 w-full">{fileInput}</div>
        {!preview && (
          <p className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
            Imports are atomic and capped at 4 MB. Merge keeps what you have and skips exact
            duplicates; replace deletes this account&apos;s mocks first and needs a safety download.
          </p>
        )}
        {preview && (
          <BackupPreviewCard
            preview={preview}
            backupName={backup.backupName}
            importMode={backup.importMode}
            changeImportMode={backup.changeImportMode}
            applyTarget={backup.applyTarget}
            changeApplyTarget={backup.changeApplyTarget}
            busy={locked}
            exportState={exportState}
            safetyDownloaded={backup.safetyDownloaded}
            onDownloadSafety={() => void backup.downloadSafetyBackup()}
            onReset={backup.resetImport}
            onCommit={() => void backup.commitImport(false)}
            settingsChange={settingsChange}
            applyJournal={backup.applyJournal}
            changeApplyJournal={backup.changeApplyJournal}
            onOpenReplace={onOpenReplace}
          />
        )}
      </PanelCard>

      <details className="border-t border-border pt-4 text-[13px]">
        <summary className="cursor-pointer font-medium focus-visible:outline-2 focus-visible:outline-ring">
          Moving to another account
        </summary>
        <p className="mt-2 max-w-[70ch] leading-relaxed text-muted-foreground">
          Download a JSON backup, sign out, then sign in with the other account. Import the file
          there, review the preview, and choose Merge or Replace. This transfers your data, not your
          login identity.
        </p>
      </details>
    </div>
  );
}

function BackupPreviewCard({
  preview,
  backupName,
  importMode,
  changeImportMode,
  applyTarget,
  changeApplyTarget,
  busy,
  exportState,
  safetyDownloaded,
  onDownloadSafety,
  onReset,
  onCommit,
  settingsChange,
  applyJournal,
  changeApplyJournal,
  onOpenReplace,
}: {
  preview: BackupPreview;
  backupName: string;
  importMode: ImportMode;
  changeImportMode: (mode: ImportMode) => void;
  applyTarget: boolean;
  changeApplyTarget: (apply: boolean) => void;
  busy: boolean;
  exportState: ExportState;
  safetyDownloaded: boolean;
  onDownloadSafety: () => void;
  onReset: () => void;
  onCommit: () => void;
  settingsChange: boolean;
  applyJournal: boolean;
  changeApplyJournal: (value: boolean) => void;
  onOpenReplace: () => void;
}) {
  const plannerRows =
    preview.planner.planTasks +
    preview.planner.planDays +
    preview.planner.personalTasks +
    preview.planner.todoGroups +
    preview.planner.plans +
    preview.planner.planItems;
  const journalChanges =
    !!preview.journal?.selected && preview.journal.entries + preview.journal.capsules > 0;
  const hasImportChanges =
    preview.importable > 0 || settingsChange || plannerRows > 0 || journalChanges;
  return (
    <div className="mt-5 w-full border-t border-border pt-5 text-foreground">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="break-words text-sm font-medium text-foreground">
            {backupName || "Backup file"}
          </p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {preview.legacy ? "Legacy backup · attempts only" : `Format v${preview.formatVersion}`}
            {preview.exportedAt ? ` · exported ${longDate(preview.exportedAt)}` : ""}
          </p>
        </div>
        <span className="text-[13px] tabular-nums text-muted-foreground">
          {preview.total} attempt{preview.total === 1 ? "" : "s"} · {preview.subjectResults} subject
          result
          {preview.subjectResults === 1 ? "" : "s"}
        </span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(
          [
            ["New mocks", preview.importable],
            ["Duplicates skipped", preview.skippedDuplicates],
            ["Conflicts", preview.conflicts],
            [
              importMode === "replace" ? "Mocks to delete" : "Mocks in this account",
              importMode === "replace" ? preview.willDelete : preview.existingTargetCount,
            ],
          ] as const
        ).map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="font-semibold tabular-nums">{value}</p>
          </div>
        ))}
      </div>

      {plannerRows > 0 && (
        <div className="mt-4 border-t border-border pt-4">
          <p className="text-xs font-medium text-foreground">Planner work in this file</p>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
            {preview.planner.planTasks} plan task progress · {preview.planner.planDays} day records
            · {preview.planner.personalTasks} personal tasks · {preview.planner.todoGroups} groups ·{" "}
            {preview.planner.plans} schedules with {preview.planner.planItems} rows. Planner work is
            always merged: a completed item never becomes incomplete, and a re-import never reopens
            a task you have since finished.
          </p>
        </div>
      )}

      {importMode === "replace" && (
        <p className="mt-4 rounded-xl bg-destructive/10 p-3.5 text-[13px] leading-relaxed text-foreground">
          Replace deletes <strong>{preview.willDelete}</strong> existing mocks in this account, then
          imports <strong>{preview.importable}</strong> from the backup. Planner work is never
          deleted.
        </p>
      )}

      <div className="mt-4">
        <p className="text-xs font-medium text-foreground">Import mode</p>
        <SegmentedControl
          className="mt-1.5"
          label="Import mode"
          size="sm"
          value={importMode}
          onValueChange={(mode) => changeImportMode(mode as ImportMode)}
          options={[
            { value: "merge", label: "Merge into this account", disabled: busy },
            { value: "replace", label: "Replace this account", disabled: busy },
          ]}
        />
      </div>

      {preview.journal?.available && (
        <div className="mt-3">
          <Checkbox
            checked={applyJournal}
            onCheckedChange={changeApplyJournal}
            disabled={busy}
            label="Import private journal separately"
            description="Existing dates and letters are always kept, including in Replace mode."
          />
          {preview.journal.selected && (
            <p className="mt-2 text-xs text-muted-foreground">
              {preview.journal.entries} new entries · {preview.journal.capsules} letters ·{" "}
              {preview.journal.conflicts} existing dates kept
            </p>
          )}
        </div>
      )}

      <div className="mt-3">
        {preview.settings.available ? (
          <Checkbox
            checked={applyTarget}
            disabled={busy}
            onCheckedChange={changeApplyTarget}
            label="Apply scope and targets from the backup"
            description="Exam, enabled tiers, percentile goals and tier targets"
          />
        ) : (
          <p className="text-[13px] text-muted-foreground">This backup has no settings to apply.</p>
        )}
      </div>

      {preview.conflicts > 0 && (
        <p className="mt-3 text-[13px] leading-relaxed">
          {preview.conflicts} record{preview.conflicts === 1 ? "" : "s"} share a name, date and type
          with existing mocks but differ in content. Merge adds them rather than silently dropping
          them.
        </p>
      )}

      {preview.warnings.length > 0 && (
        <ul className="mt-3 space-y-1 text-[13px]">
          {preview.warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2 sm:justify-start">
        {importMode === "merge" ? (
          <Button size="sm" disabled={busy || !hasImportChanges} onClick={onCommit}>
            {preview.importable > 0
              ? `Import ${preview.importable} mock${preview.importable === 1 ? "" : "s"}`
              : plannerRows > 0 || journalChanges
                ? "Import selected data"
                : settingsChange
                  ? "Apply settings"
                  : "Nothing to import"}
          </Button>
        ) : (
          <>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              loading={exportState.status === "pending" && exportState.kind === "safety"}
              statusLabels={{ pending: "Preparing" }}
              onClick={onDownloadSafety}
              icon={<PlainIcon name="download" size={14} />}
            >
              Download current backup
            </Button>
            <Button
              size="sm"
              variant="destructive"
              disabled={busy || !safetyDownloaded}
              onClick={onOpenReplace}
            >
              Replace account data…
            </Button>
          </>
        )}
        <Button size="sm" variant="ghost" disabled={busy} onClick={onReset}>
          Cancel
        </Button>
      </div>
      {importMode === "replace" && (
        <div className="mt-3">
          <ExportError
            state={exportState}
            kind="safety"
            disabled={busy}
            onRetry={onDownloadSafety}
          />
        </div>
      )}
      {importMode === "replace" && safetyDownloaded && (
        <div className="mt-2 flex items-center gap-1.5 text-[13px] text-success">
          <PlainIcon name="check" size={13} tone="success" />
          Safety backup downloaded. Verify it before replacing this account.
        </div>
      )}
    </div>
  );
}
