"use client";

import * as React from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Icon } from "@/components/icon";
import { LiveQR } from "@/components/live-qr";
import { Spinner } from "@/components/spinner";
import { cn } from "@/lib/utils";
import type { CloudFileView } from "@/lib/storage/file-view";
import { formatBytes } from "@/lib/storage/file-view";
import {
  describeShareExpiry,
  isShareExpired,
  SHARE_DEFAULT_EXPIRY,
  SHARE_EXPIRY_OPTIONS,
  type ShareExpiryId,
} from "@/lib/storage/share-core";
import { useCloudShare } from "@/components/use-storage-status";

/**
 * Share one file with a public link.
 *
 * The dialog owns exactly one file's link (one link per file is the schema's
 * rule), so it can say plainly which of three things is true: nothing is shared
 * yet, a link is live, or a link has expired. Every path out of it is explicit —
 * Create, Copy, Revoke — and none of them is hidden behind a hover.
 *
 * The QR is the same URL as the Copy button, not a second kind of link: a
 * recipient scanning it sees the page the sender copied. `LiveQR` is given
 * `status` rather than being remounted, so an expired code dims and turns into
 * its own Refresh instead of a code that looks scannable but is not.
 *
 * Creation is deliberately on an explicit button rather than on open: opening a
 * dialog should never publish a file.
 */

export function ShareDialog({
  file,
  open,
  onOpenChange,
}: {
  file: CloudFileView | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  // Keyed by the parent: a new file is a new dialog, so no effect has to reset
  // expiry or copy state when the target changes.
  if (!open || !file) return null;
  return (
    <ShareDialogBody
      key={file.id}
      file={file}
      open={open}
      onOpenChange={onOpenChange}
    />
  );
}

function ShareDialogBody({
  file,
  open,
  onOpenChange,
}: {
  file: CloudFileView;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  const share = useCloudShare(file.id);
  const [expiry, setExpiry] = React.useState<ShareExpiryId>(SHARE_DEFAULT_EXPIRY);
  const [copied, setCopied] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Your browser wouldn't let the page copy. Select the link and copy it yourself.");
    }
  };

  const create = async () => {
    setError(null);
    try {
      await share.create(expiry);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "That link couldn't be created. Try again.",
      );
    }
  };

  const revoke = async () => {
    setError(null);
    try {
      await share.revoke();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "That link couldn't be revoked. Try again.",
      );
    }
  };

  const live = share.share && !isShareExpired(
    share.share.expiresAt ? new Date(share.share.expiresAt) : null,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Share ${file.name}`}
      description="Anyone with the link can view this file. They don't need an account, and they can't edit or delete it."
      size="md"
      bodyClassName="no-scrollbar"
    >
      <div className="flex flex-col gap-5">
        {/* The file being shared */}
        <div className="flex items-center gap-3 rounded-xl bg-muted/50 px-3 py-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]">
            <Icon name={file.kind === "image" ? "image" : "fileText"} size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-medium text-foreground">
              {file.name}
            </p>
            <p className="text-[11.5px] text-muted-foreground">
              {formatBytes(file.byteSize)} · view only
            </p>
          </div>
        </div>

        {share.loading ? (
          <div className="flex items-center gap-2 py-6 text-[12.5px] text-muted-foreground">
            <Spinner size="sm" label="Checking the link" />
            Checking the existing link…
          </div>
        ) : live && share.share ? (
          /* ── A live link ─────────────────────────────── */
          <div className="flex flex-col gap-4">
            <div className="flex flex-col items-center gap-3 rounded-xl bg-muted/40 px-4 py-5">
              <LiveQR
                value={share.share.url}
                size={188}
                label={`QR code for the link to ${file.name}`}
                color="var(--primary)"
              />
              <p className="max-w-[34ch] text-center text-[11.5px] leading-snug text-muted-foreground">
                Scan to open on a phone, or copy the link below.
              </p>
            </div>

            <div className="flex min-w-0 items-center gap-2 rounded-xl bg-background px-3 py-2 shadow-[inset_0_0_0_1px_var(--border)]">
              <Icon name="share" size={14} className="shrink-0 text-muted-foreground" />
              <input
                readOnly
                value={share.share.url}
                aria-label="Share link"
                onFocus={(event) => event.currentTarget.select()}
                className="min-w-0 flex-1 bg-transparent text-[12.5px] text-foreground outline-none"
              />
              <Button type="button" size="sm" variant="outline" onClick={() => void copy(share.share!.url)}>
                <Icon name={copied ? "check" : "copy"} size={13} />
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[12px] text-muted-foreground">
                {describeShareExpiry(
                  share.share.expiresAt ? new Date(share.share.expiresAt) : null,
                )}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={share.busy}
                  onClick={() => void revoke()}
                >
                  Revoke link
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={share.busy}
                  onClick={() => void create()}
                >
                  {share.busy ? "Replacing…" : "Replace link"}
                </Button>
              </div>
            </div>
            <p className="text-[11.5px] leading-snug text-muted-foreground">
              Replacing the link mints a new address and stops the current one
              working — use it if the link went somewhere you didn&apos;t intend.
            </p>
          </div>
        ) : (
          /* ── Not shared, or expired ───────────────────── */
          <div className="flex flex-col gap-4">
            {share.share && !live ? (
              <div className="flex flex-col gap-2 rounded-xl bg-warning/10 px-3.5 py-3">
                <p className="text-[12.5px] font-medium text-foreground">
                  The previous link has expired
                </p>
                <p className="text-[12px] leading-snug text-muted-foreground">
                  Create a new one to share this file again. The old address
                  stays dead.
                </p>
              </div>
            ) : null}

            <fieldset className="flex flex-col gap-2">
              <legend className="text-[12px] font-medium text-foreground">
                Link expires after
              </legend>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {SHARE_EXPIRY_OPTIONS.map((option) => (
                  <label
                    key={option.id}
                    className={cn(
                      "flex cursor-pointer items-center justify-center rounded-lg px-2 py-1.5 text-[12px] font-medium transition-colors",
                      expiry === option.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="share-expiry"
                      value={option.id}
                      checked={expiry === option.id}
                      onChange={() => setExpiry(option.id)}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <Button
              type="button"
              disabled={share.busy}
              onClick={() => void create()}
            >
              <Icon name="share" size={14} />
              {share.busy ? "Creating link…" : "Create share link"}
            </Button>
            <p className="text-[11.5px] leading-snug text-muted-foreground">
              A public link is readable by anyone it reaches. Don&apos;t share
              anything you wouldn&apos;t hand to a stranger.
            </p>
          </div>
        )}

        {error || share.error ? (
          <p role="alert" className="text-[12px] leading-snug text-destructive">
            {error ?? share.error?.message}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
