"use client";

import * as React from "react";
import { MODAL_ROOT, SCRIM, useModal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { CLOUD_KIND_LABELS, formatBytes, type CloudFileView } from "@/features/storage/file-view";
import { FilePreview } from "@/features/storage/client/file-preview";

/**
 * The one full-screen preview stage.
 *
 * Every non-image kind opens here — video, audio, PDF, and the kinds this app
 * honestly cannot open (archives, office documents) which still deserve a
 * place that says so and offers the way out. Images never reach this stage:
 * the grid's image viewer grows the thumbnail into a full view instead, which
 * is the better shape for flipping through screenshots.
 *
 * Built on the house modal primitive, so focus is trapped and returned,
 * Escape asks to close, and the page behind never scrolls.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

const SOURCE_LABEL: Record<CloudFileView["source"], string> = {
  chat: "Attached in a chat",
  schedule: "Read for a custom schedule",
  library: "Uploaded here",
};

export interface FileStageProps {
  file: CloudFileView | null;
  onClose: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (ids: string[]) => void;
}

export function FileStage({ file, onClose, onRename, onDelete }: FileStageProps) {
  const open = file !== null;
  const reduced = useInteractionReducedMotion();
  const { dialog, mounted, shown } = useModal(open, onClose, reduced ? 0 : 180);
  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const cancelingRef = React.useRef(false);

  // Each opening starts with the name intact, never last time's draft.
  const [prevOpen, setPrevOpen] = React.useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open && file) {
      setRenaming(false);
      setDraft(file.name);
    }
  }

  if (!mounted || !file) return null;

  const commitRename = () => {
    if (cancelingRef.current) {
      cancelingRef.current = false;
      return;
    }
    const name = draft.trim();
    setRenaming(false);
    if (name && name !== file.name) onRename(file.id, name);
  };

  return (
    <dialog
      ref={dialog}
      aria-label={renaming ? "Rename file" : `Preview of ${file.name}`}
      className={MODAL_ROOT}
      onClick={(event) => {
        if (event.target === dialog.current) onClose();
      }}
    >
      <div aria-hidden="true" className={SCRIM} onClick={onClose} />
      <div
        data-modal-panel=""
        tabIndex={-1}
        role="presentation"
        className="absolute inset-0 mx-auto flex min-h-0 w-full max-w-[1100px] flex-col p-3 outline-none sm:p-5"
        style={{
          opacity: shown ? 1 : 0,
          transform: shown || reduced ? "none" : "translateY(0.625rem) scale(0.985)",
          transition: reduced
            ? "none"
            : "opacity var(--dur-enter, 180ms) var(--ease-out-soft), transform var(--dur-view, 200ms) var(--ease-out-soft)",
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl bg-popover text-popover-foreground shadow-2xl ring-1 ring-inset ring-border">
          {/* ── header: name, meta, close ─────────────── */}
          <div className="flex items-start gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0 flex-1">
              {renaming ? (
                <input
                  autoFocus
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      event.preventDefault();
                      commitRename();
                    }
                    if (event.key === "Escape") {
                      event.preventDefault();
                      event.stopPropagation();
                      cancelingRef.current = true;
                      setDraft(file.name);
                      setRenaming(false);
                    }
                  }}
                  aria-label="New name"
                  className="w-full rounded-md bg-background px-2 py-1 text-[15px] font-medium ring-1 ring-ring outline-none"
                />
              ) : (
                <h2 className="truncate text-[15px] font-medium text-foreground" title={file.name}>
                  {file.name}
                </h2>
              )}
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {CLOUD_KIND_LABELS[file.kind]} · {formatBytes(file.byteSize)} ·{" "}
                {SOURCE_LABEL[file.source]}
                {file.hoursLeft !== null ? ` · deletes in ${file.hoursLeft}h` : ""}
              </p>
            </div>
            <button
              type="button"
              aria-label="Close preview"
              onClick={onClose}
              className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:size-11 ${FOCUS}`}
            >
              <Icon name="close" size={14} />
            </button>
          </div>

          {/* ── the preview itself ────────────────────── */}
          <div className="min-h-0 flex-1 overflow-auto bg-muted">
            <FilePreview file={file} />
          </div>

          {/* ── actions ───────────────────────────────── */}
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5">
            {file.downloadUrl ? (
              <a
                href={file.downloadUrl}
                download={file.name}
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium tonal-action bg-primary text-primary-foreground hover:bg-primary/90 pointer-coarse:min-h-11 ${FOCUS}`}
              >
                <Icon name="download" size={13} />
                Download
              </a>
            ) : null}
            {file.url ? (
              <a
                href={file.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[12.5px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:min-h-11 ${FOCUS}`}
              >
                <Icon name="share" size={13} />
                Open in a new tab
              </a>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDraft(file.name);
                setRenaming(true);
              }}
            >
              <Icon name="edit" size={13} />
              Rename
            </Button>
            <span className="flex-1" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-destructive hover:bg-destructive/10"
              onClick={() => {
                const id = file.id;
                onClose();
                onDelete([id]);
              }}
            >
              <Icon name="trash" size={13} />
              Delete
            </Button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
