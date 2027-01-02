"use client";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Alert } from "@/components/ui/alert";
import { Dropzone, type DropzoneHandle } from "@/components/ui/dropzone";
import { BACKUP_MAX_BYTES } from "@/features/backup/backup-plan";
import { useBackupImport } from "./use-backup-import";
import { SettingsView } from "./settings-view";
import type { ExportKind, ExportState } from "./data-panel";
import { toast } from "@/components/ui/toast-stack";

/**
 * Client shell for `/settings`.
 *
 * The settings panels own their own drafts (react-hook-form + the settings
 * guard). This wrapper owns only the account-level backup flow — the file
 * input, the preview/fingerprint/confirm sequence, and the export download —
 * which used to live in the workspace shell because the hidden file input was
 * rendered there.
 */
export function SettingsRoute({ userName, userEmail }: { userName: string; userEmail: string }) {
  const fileRef = useRef<DropzoneHandle>(null);
  const [busy, setBusy] = useState(false);
  const [exportState, setExportState] = useState<ExportState>({ status: "idle" });
  const resetFile = useCallback(() => fileRef.current?.clear(), []);

  const download = useCallback(
    async (kind: ExportKind, includeJournal = false): Promise<boolean> => {
      const format = kind === "csv" ? "csv" : "json";
      setExportState({ status: "pending", kind });
      try {
        const response = await fetch(
          `/api/backup?format=${format}&includeJournal=${includeJournal}`,
          {
            cache: "no-store",
          },
        );
        if (!response.ok) {
          const body = await response.json().catch(() => null);
          if (response.status === 401) window.dispatchEvent(new Event("ssc:session-ended"));
          if (body?.error?.code === "AUTH_UNAVAILABLE")
            window.dispatchEvent(new Event("ssc:auth-unavailable"));
          throw new Error(body?.error?.message ?? "Export failed");
        }
        const blob =
          format === "json"
            ? new Blob([await response.text()], { type: "application/json" })
            : await response.blob();
        const date = new Date().toISOString().slice(0, 10);
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download =
          format === "json" ? `ssc-insight-backup-${date}.json` : `ssc-insight-export-${date}.csv`;
        anchor.click();
        // Some browsers start reading the blob only after the click has returned.
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setExportState({ status: "idle" });
        return true;
      } catch (error) {
        setExportState({
          status: "error",
          kind,
          message:
            error instanceof Error && error.message && !(error instanceof TypeError)
              ? error.message
              : "The server couldn't be reached. Check your connection.",
        });
        return false;
      }
    },
    [],
  );

  /** Re-read the server payload after an import applied incoming settings. */
  const reloadSettings = useCallback(async () => {
    window.location.reload();
  }, []);

  const downloadSafetyCopy = useCallback(() => download("safety"), [download]);
  const exportCopy = useCallback(
    async (format: "json" | "csv", includeJournal?: boolean) => {
      if (!(await download(format, includeJournal))) return;
      toast.success(format === "json" ? "JSON backup downloaded" : "CSV downloaded", {
        description: "Look in your browser's downloads.",
      });
    },
    [download],
  );

  const backup = useBackupImport({
    downloadSafetyCopy,
    refresh: reloadSettings,
    onTargetApplied: () => void reloadSettings(),
    setBusy,
    resetFile,
  });

  return (
    <>
      <SettingsView
        userName={userName}
        userEmail={userEmail}
        busy={busy}
        exportState={exportState}
        onDownload={(format, includeJournal) => void exportCopy(format, includeJournal)}
        fileInput={
          <Dropzone
            ref={fileRef}
            size="sm"
            accept=".json,application/json"
            multiple={false}
            maxFiles={1}
            maxSize={BACKUP_MAX_BYTES}
            disabled={busy}
            title="Drop a JSON backup, or browse"
            onFiles={(files) => void backup.readBackup(files[0])}
          />
        }
        backup={backup}
        onOpenReplace={() => backup.setReplaceOpen(true)}
      />
      <Dialog
        open={backup.replaceOpen && backup.preview !== null}
        onOpenChange={backup.setReplaceOpen}
      >
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>Replace this account’s data?</DialogTitle>
            <DialogDescription>
              Signed in as {userEmail || "the current account"}. This action cannot be undone from
              the app.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            {backup.preview && (
              <div className="space-y-3 text-sm">
                <p>
                  This permanently deletes{" "}
                  <strong className="tabular-nums">{backup.preview.willDelete}</strong> existing
                  mocks in this account and imports{" "}
                  <strong className="tabular-nums">{backup.preview.importable}</strong> mocks from
                  the backup.
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Settings:{" "}
                  {backup.applyTarget && backup.preview.settings.available
                    ? backup.preview.settings.changed
                      ? "apply the backup's exam scope and targets"
                      : "same as the current scope"
                    : "keep the current exam scope and targets"}
                  .{" "}
                  {backup.safetyDownloaded
                    ? "A safety backup was downloaded."
                    : "Download a safety backup first."}
                </p>
                <Alert
                  tone="danger"
                  title="Keep the downloaded safety backup until you have verified the imported data."
                >
                  This cannot be undone from the app. Your Trash is not affected.
                </Alert>
              </div>
            )}
          </DialogBody>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={busy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={busy || !backup.safetyDownloaded}
              onClick={() => void backup.commitImport(true)}
            >
              Replace account data
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
