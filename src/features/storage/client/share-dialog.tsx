"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { LiveQR } from "@/features/storage/client/live-qr";
import { Spinner } from "@/components/ui/spinner";
import { useCloudShare } from "@/features/storage/client/use-storage-status";
import { cn } from "@/components/ui/class-names";
import type { CloudFileView } from "@/features/storage/file-view";
import { formatBytes } from "@/features/storage/file-view";
import {
  describeShareExpiry,
  isShareExpired,
  SHARE_DEFAULT_EXPIRY,
  SHARE_EXPIRY_OPTIONS,
  type ShareExpiryId,
} from "@/features/storage/share-core";

/**
 * Share one file by link.
 *
 * Sized to fit a laptop window without scrolling. The shell (header, body,
 * footer) uses the dialog's own 24px gutters; inside the body one spacing
 * scale runs through — 12px between sections and inside cards, 8px between
 * siblings — and three type sizes (13 / 12 / 11).
 *
 * Every state shares one skeleton: the file row (which carries the link's
 * status as a badge), then a two-column card, then a quiet line. The state's
 * actions sit in the dialog footer, which stays mounted in every state.
 *
 *  - checking → the card holds a spinner
 *  - none     → controls on the left, a ghost QR on the right
 *  - live     → the link on the left, the real QR on the right
 *
 * The card and the footer keep their height across all three, so creating a
 * link reads as the card filling in rather than the dialog changing shape.
 */

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

/**
 * Height of the main card; every state matches it. Phones hide the QR column,
 * so there it only has to cover the controls.
 */
const CARD_HEIGHT = "min-h-[96px] sm:min-h-[166px]";

/** The two-column card shared by the create and live states. */
const CARD =
  "grid gap-3 rounded-xl bg-muted/30 p-3 ring-1 ring-inset ring-border/60 sm:grid-cols-[minmax(0,1fr)_auto]";

/** The right-hand QR column, divided from the left by a hairline. */
const QR_COLUMN =
  "flex flex-col items-center justify-center gap-1.5 border-t border-border/60 pt-3 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0";

/** The quiet line under the card. Same height in both states. */
const FOOTER = "flex min-h-11 flex-col justify-center border-t border-border/60 pt-3";

const QR_SIZE = 104;

type ShareStatus = "checking" | "live" | "expired" | "none";

export function ShareDialog({
  file,
  open,
  onOpenChange,
}: {
  file: CloudFileView | null;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}) {
  // Retain the last non-null file so <Dialog> stays mounted across close,
  // preserving the exit animation and modal focus restoration.
  const [cachedFile, setCachedFile] = React.useState<CloudFileView | null>(file);
  if (file && file !== cachedFile) setCachedFile(file);
  const activeFile = file ?? cachedFile;
  if (!activeFile) return null;
  return (
    <ShareDialogBody
      key={activeFile.id}
      file={activeFile}
      open={open && Boolean(file)}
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
  // `window.setTimeout` returns a numeric handle in the browser. A
  // `ReturnType<typeof window.setTimeout>` ref would resolve to Node's
  // `Timeout` here, because the ambient setTimeout is overloaded and
  // `ReturnType` reads its last signature.
  const copyTimeoutRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
    };
  }, []);

  const copy = async (url: string) => {
    setError(null);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      if (copyTimeoutRef.current !== null) {
        window.clearTimeout(copyTimeoutRef.current);
      }
      copyTimeoutRef.current = window.setTimeout(() => {
        setCopied(false);
      }, 1800);
    } catch {
      setError("Your browser couldn't copy the link. Select it and copy it manually.");
    }
  };

  const create = async () => {
    setError(null);
    try {
      await share.create(expiry);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The link couldn't be created. Try again.");
    }
  };

  const revoke = async () => {
    setError(null);
    try {
      await share.revoke();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The link couldn't be revoked. Try again.");
    }
  };

  const expiresAt = share.share?.expiresAt ? new Date(share.share.expiresAt) : null;
  const isLive = Boolean(share.share && !isShareExpired(expiresAt));
  const status: ShareStatus = share.loading
    ? "checking"
    : isLive
      ? "live"
      : share.share
        ? "expired"
        : "none";
  const errorMessage = error ?? share.error?.message ?? null;

  const live = status === "live" ? share.share : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Share file</DialogTitle>
          <DialogDescription>
            Anyone with the link can view this file. No account needed.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="flex flex-col gap-3">
            <FileSummary file={file} status={status} />

            {status === "checking" ? (
              <LoadingState />
            ) : live ? (
              <LiveShareState
                file={file}
                url={live.url}
                expiresAt={expiresAt}
                copied={copied}
                onCopy={copy}
              />
            ) : (
              <CreateShareState
                expired={status === "expired"}
                expiry={expiry}
                busy={share.busy}
                onExpiryChange={setExpiry}
              />
            )}

            {errorMessage ? <ErrorNote message={errorMessage} /> : null}
          </div>
        </DialogBody>
        {/* Mounted in every state, so the dialog keeps its shape while the
            card fills in. */}
        <DialogFooter>
          {status === "checking" ? (
            <Button type="button" loading>
              Checking…
            </Button>
          ) : live ? (
            <>
              <Button
                type="button"
                variant="ghost"
                icon={<Icon name="trash" size={13} />}
                disabled={share.busy}
                onClick={() => void revoke()}
                className={cn("text-destructive hover:text-destructive", FOCUS)}
              >
                Revoke
              </Button>
              <Button
                type="button"
                variant="outline"
                icon={<Icon name="refresh" size={13} />}
                loading={share.busy}
                disabled={share.busy}
                onClick={() => void create()}
                className={cn("min-w-[112px]", FOCUS)}
              >
                Replace
              </Button>
            </>
          ) : (
            <Button
              type="button"
              icon={<Icon name="share" size={14} />}
              loading={share.busy}
              onClick={() => void create()}
            >
              {status === "expired" ? "Create new link" : "Create share link"}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ── the file being shared, with the link's status ────────────────── */

function FileSummary({ file, status }: { file: CloudFileView; status: ShareStatus }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5 rounded-xl bg-muted/40 px-3 py-2.5 ring-1 ring-inset ring-border/60">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-background text-muted-foreground shadow-sm ring-1 ring-border/60">
        <Icon name={file.kind === "image" ? "image" : "fileText"} size={15} />
      </span>
      <div className="min-w-0 flex-1">
        <p title={file.name} className="truncate text-[13px] font-medium leading-5 text-foreground">
          {file.name}
        </p>
        <p className="truncate text-xs leading-4 text-muted-foreground">
          <span className="tabular-nums">{formatBytes(file.byteSize)}</span>
          <span aria-hidden="true" className="mx-1.5 text-muted-foreground/40">
            ·
          </span>
          View only
        </p>
      </div>
      <StatusBadge status={status} />
    </div>
  );
}

const STATUS_BADGE: Record<
  ShareStatus,
  { label: string; tone: string; dot: string; live?: boolean }
> = {
  checking: {
    label: "Checking…",
    tone: "bg-muted text-muted-foreground ring-border/60",
    dot: "bg-muted-foreground/50 animate-pulse motion-reduce:animate-none",
  },
  live: {
    label: "Link is live",
    tone: "bg-success/10 text-foreground ring-success/20",
    dot: "bg-success",
    live: true,
  },
  expired: {
    label: "Link expired",
    tone: "bg-warning/10 text-foreground ring-warning/20",
    dot: "bg-warning",
  },
  none: {
    label: "Not shared",
    tone: "bg-muted text-muted-foreground ring-border/60",
    dot: "bg-muted-foreground/40",
  },
};

function StatusBadge({ status }: { status: ShareStatus }) {
  const badge = STATUS_BADGE[status];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium leading-4 ring-1 ring-inset",
        badge.tone,
      )}
    >
      <span className="relative flex size-1.5">
        {badge.live ? (
          <span
            aria-hidden="true"
            className="absolute inline-flex h-full w-full animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden"
          />
        ) : null}
        <span className={cn("relative inline-flex size-1.5 rounded-full", badge.dot)} />
      </span>
      {badge.label}
    </span>
  );
}

/* ── checking ──────────────────────────────────────────────────────── */

function LoadingState() {
  return (
    <div
      role="status"
      // Same height as the card so the dialog doesn't jump when the answer
      // arrives.
      className={cn(
        "flex items-center justify-center gap-2 rounded-xl bg-muted/30 text-[12px] text-muted-foreground ring-1 ring-inset ring-border/60",
        CARD_HEIGHT,
      )}
    >
      <Spinner size="sm" label="Checking the link" />
      Checking for an existing link…
    </div>
  );
}

/* ── a live link ───────────────────────────────────────────────────── */

function LiveShareState({
  file,
  url,
  expiresAt,
  copied,
  onCopy,
}: {
  file: CloudFileView;
  url: string;
  expiresAt: Date | null;
  copied: boolean;
  onCopy: (url: string) => Promise<void>;
}) {
  return (
    <div className="flex flex-col gap-3">
      {/* Link on the left, QR on the right. Stacks on narrow screens. */}
      <div className={cn(CARD, CARD_HEIGHT)}>
        <div className="flex min-w-0 flex-col justify-center gap-2">
          <div className="flex items-center justify-between gap-2 leading-4">
            <span className="text-[12px] font-medium text-foreground">Share link</span>
            <span className="inline-flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
              <Icon name="clock" size={11} />
              {describeShareExpiry(expiresAt)}
            </span>
          </div>
          <LinkField url={url} copied={copied} onCopy={onCopy} />
        </div>

        <div className={QR_COLUMN}>
          <div className="rounded-lg bg-background p-2 shadow-sm ring-1 ring-border/60">
            <LiveQR
              value={url}
              size={QR_SIZE}
              label={`QR code for the link to ${file.name}`}
              color="var(--primary)"
            />
          </div>
          <p className="text-xs leading-4 text-muted-foreground">Scan to open</p>
        </div>
      </div>

      {/* What Replace does, on the line the create state uses for its facts. */}
      <div className={FOOTER}>
        <p className="text-xs leading-4 text-muted-foreground">
          Replacing issues a new address and disables this one.
        </p>
      </div>
    </div>
  );
}

function LinkField({
  url,
  copied,
  onCopy,
}: {
  url: string;
  copied: boolean;
  onCopy: (url: string) => Promise<void>;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-lg bg-background p-1 pl-2.5 shadow-sm ring-1 ring-inset ring-border/70 transition-shadow focus-within:ring-2 focus-within:ring-ring/40">
      <Icon name="link" size={13} className="shrink-0 text-muted-foreground" />
      <input
        readOnly
        value={url}
        title={url}
        aria-label="Share link"
        onFocus={(event) => event.currentTarget.select()}
        className="h-8 min-w-0 flex-1 truncate bg-transparent font-mono text-xs text-foreground outline-none selection:bg-primary/20"
      />
      {/* Fixed minimum width so "Copied" never resizes the row. */}
      <Button
        type="button"
        size="sm"
        variant={copied ? "brand" : "outline"}
        onClick={() => void onCopy(url)}
        className="min-w-[76px] shrink-0 justify-center"
      >
        <Icon name={copied ? "check" : "copy"} size={12} />
        {copied ? "Copied" : "Copy"}
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Link copied to clipboard" : ""}
      </span>
    </div>
  );
}

/* ── no live link ──────────────────────────────────────────────────── */

function CreateShareState({
  expired,
  expiry,
  busy,
  onExpiryChange,
}: {
  expired: boolean;
  expiry: ShareExpiryId;
  busy: boolean;
  onExpiryChange: (expiry: ShareExpiryId) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {/* Same card as the live state: controls where the link will be,
          a ghost QR where the real one will appear. */}
      <div className={cn(CARD, CARD_HEIGHT)}>
        <div className="flex min-w-0 flex-col justify-center gap-2">
          <fieldset className="flex min-w-0 flex-col gap-2" disabled={busy}>
            <div className="flex items-center justify-between gap-2 leading-4">
              <legend className="float-left text-[12px] font-medium text-foreground">
                Link duration
              </legend>
              {expired ? (
                <span className="inline-flex items-center gap-1 text-xs text-foreground">
                  <Icon name="clock" size={11} className="text-warning" />
                  Previous link expired
                </span>
              ) : null}
            </div>

            {/* A 2×2 track; the selected option lifts out of it. */}
            <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted/60 p-1 ring-1 ring-inset ring-border/50">
              {SHARE_EXPIRY_OPTIONS.map((option) => {
                const selected = expiry === option.id;
                return (
                  <label
                    key={option.id}
                    className={cn(
                      "flex h-8 cursor-pointer select-none items-center justify-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors",
                      "focus-within:ring-2 focus-within:ring-ring/40",
                      selected
                        ? "bg-primary/10 text-foreground shadow-sm ring-1 ring-primary/40"
                        : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                    )}
                  >
                    <input
                      type="radio"
                      name="share-expiry"
                      value={option.id}
                      checked={selected}
                      onChange={() => onExpiryChange(option.id)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={cn(
                        "size-1.5 shrink-0 rounded-full transition-all",
                        selected ? "bg-primary" : "w-0",
                      )}
                    />
                    {option.label}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </div>

        {/* Hidden on phones — there it's decoration, not information. */}
        <div className={cn(QR_COLUMN, "hidden sm:flex")}>
          <GhostQR busy={busy} />
          <p className="text-xs leading-4 text-muted-foreground">
            {busy ? "Generating…" : "QR appears here"}
          </p>
        </div>
      </div>

      {/* What the recipient gets, on the line the live state uses for its
          note on Replace. */}
      <div className={FOOTER}>
        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs leading-4 text-muted-foreground">
          {["View only", "No account needed", "Revoke anytime"].map((item) => (
            <li key={item} className="inline-flex items-center gap-1.5">
              <span className="grid size-3.5 place-items-center rounded-full bg-success/10 text-success">
                <Icon name="check" size={9} />
              </span>
              {item}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ── the placeholder QR ────────────────────────────────────────────── */

/** A deterministic, QR-looking pattern on a 21×21 grid (version-1 size). */
const GHOST_GRID = 21;
const GHOST_MODULES: Array<[number, number]> = (() => {
  const cells: Array<[number, number]> = [];
  const inFinder = (x: number, y: number) =>
    (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
  const inCentre = (x: number, y: number) => x >= 7 && x <= 13 && y >= 7 && y <= 13;
  for (let y = 0; y < GHOST_GRID; y++) {
    for (let x = 0; x < GHOST_GRID; x++) {
      if (inFinder(x, y) || inCentre(x, y)) continue;
      if ((x * 7 + y * 13 + x * y) % 5 < 2) cells.push([x, y]);
    }
  }
  return cells;
})();
const GHOST_FINDERS: Array<[number, number]> = [
  [0, 0],
  [14, 0],
  [0, 14],
];

function GhostQR({ busy }: { busy: boolean }) {
  return (
    <div className="relative rounded-lg bg-background p-2 shadow-sm ring-1 ring-border/60">
      <svg
        viewBox={`0 0 ${GHOST_GRID} ${GHOST_GRID}`}
        width={QR_SIZE}
        height={QR_SIZE}
        shapeRendering="crispEdges"
        aria-hidden="true"
        className={cn(
          "text-muted-foreground/20 transition-opacity",
          busy && "animate-pulse motion-reduce:animate-none",
        )}
      >
        {GHOST_FINDERS.map(([x, y]) => (
          <g key={`${x}-${y}`} fill="currentColor">
            <path fillRule="evenodd" d={`M${x} ${y}h7v7h-7z M${x + 1} ${y + 1}v5h5v-5z`} />
            <rect x={x + 2} y={y + 2} width={3} height={3} />
          </g>
        ))}
        {GHOST_MODULES.map(([x, y]) => (
          <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="currentColor" />
        ))}
      </svg>
      <span className="absolute inset-0 grid place-items-center">
        <span className="grid size-8 place-items-center rounded-full bg-background text-muted-foreground shadow-sm ring-1 ring-border/60">
          {busy ? <Spinner size="sm" label="Generating QR code" /> : <Icon name="link" size={13} />}
        </span>
      </span>
    </div>
  );
}

/* ── something went wrong ──────────────────────────────────────────── */

function ErrorNote({ message }: { message: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-lg bg-destructive/6 px-3 py-2 ring-1 ring-inset ring-destructive/20"
    >
      <Icon name="danger" size={13} className="mt-px shrink-0 text-destructive" />
      <p className="min-w-0 text-[12px] leading-4 text-destructive">{message}</p>
    </div>
  );
}
