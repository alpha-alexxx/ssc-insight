"use client";

import { useState } from "react";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
import { Badge, type BadgeTone } from "@/components/badge";
import { PlainIcon } from "@/components/icon";
import { Skeleton } from "@/components/skeleton";
import { useErrorLogDetail } from "@/components/shared/use-error-log-data";

interface ErrorDetailDialogProps {
  errorId: string;
  onClose: () => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  formatDate: (value: string) => string;
}

const SEVERITY_TONES: Record<string, BadgeTone> = {
  fatal: "danger",
  error: "danger",
  warning: "warning",
};

/** One copy-to-clipboard affordance, reused by every block. */
function CopyButton({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      className="absolute right-1.5 top-1.5 gap-1 text-[11px]"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        } catch {
          // Clipboard permission denied — leave the button unchanged.
        }
      }}
      aria-label={`Copy ${label}`}
    >
      <PlainIcon name={copied ? "check" : "copy"} size={12} />
      {copied ? "Copied" : "Copy"}
    </Button>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-1 min-w-0 text-[13px] text-foreground">{children}</dd>
    </div>
  );
}

/**
 * The full record behind one row: the message, the stack, and the request
 * context that produced it. `stackTrace` is rendered verbatim inside a focused
 * scroll region so a long trace never widens the dialog.
 */
export function ErrorDetailDialog({
  errorId,
  onClose,
  onResolve,
  onDelete,
  formatDate,
}: ErrorDetailDialogProps) {
  const { data: row, isLoading } = useErrorLogDetail(errorId);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title="Error details"
      size="lg"
      footer={
        row ? (
          <>
            <Button
              variant="ghost"
              onClick={() => onDelete(row.id)}
              className="gap-2 text-destructive hover:bg-destructive/10"
            >
              <PlainIcon name="trash" size={14} />
              Delete
            </Button>
            <Button
              variant={row.resolved ? "outline" : "primary"}
              onClick={() => onResolve(row.id, !row.resolved)}
              className="gap-2"
            >
              <PlainIcon name={row.resolved ? "refresh" : "check"} size={14} />
              {row.resolved ? "Mark unresolved" : "Mark resolved"}
            </Button>
          </>
        ) : null
      }
    >
      {isLoading || !row ? (
        <div className="space-y-3 py-2">
          <Skeleton height={20} width={220} />
          <Skeleton height={64} />
          <Skeleton height={120} />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={SEVERITY_TONES[row.severity] ?? "neutral"} size="sm">
              {row.severity.charAt(0).toUpperCase() + row.severity.slice(1)}
            </Badge>
            <Badge tone="neutral" outline size="sm">
              {row.type}
            </Badge>
            {row.code && (
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                {row.code}
              </code>
            )}
            {row.resolved && (
              <Badge tone="success" size="sm">
                Resolved
              </Badge>
            )}
          </div>

          <div className="relative rounded-xl bg-muted p-3 pr-20">
            <p className="break-words font-mono text-[12.5px] leading-relaxed text-foreground">
              {row.message}
            </p>
            <CopyButton value={row.message} label="message" />
          </div>

          {row.stackTrace && (
            <div className="relative">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                Stack trace
              </p>
              <div
                tabIndex={0}
                role="region"
                aria-label="Stack trace"
                className="relative max-h-72 overflow-auto rounded-xl bg-muted p-3 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <pre className="whitespace-pre-wrap break-words font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {row.stackTrace}
                </pre>
              </div>
              <CopyButton value={row.stackTrace} label="stack trace" />
            </div>
          )}

          <dl className="grid gap-3 rounded-xl bg-accent/30 p-3 sm:grid-cols-2">
            <Field label="Occurrences">
              <span className="tabular-nums">{row.occurrenceCount.toLocaleString("en-IN")}</span>
            </Field>
            <Field label="First seen">{formatDate(row.firstSeenAt)}</Field>
            <Field label="Last seen">{formatDate(row.lastSeenAt)}</Field>
            <Field label="Resolved at">
              {row.resolvedAt ? formatDate(row.resolvedAt) : "—"}
            </Field>
            <Field label="Request">
              {row.requestMethod || row.requestPath ? (
                <code className="break-all font-mono text-[12px]">
                  {row.requestMethod ?? ""} {row.requestPath ?? ""}
                </code>
              ) : (
                "—"
              )}
            </Field>
            <Field label="Fingerprint">
              <code className="break-all font-mono text-[11px] text-muted-foreground">
                {row.fingerprint}
              </code>
            </Field>
            <Field label="User agent">
              <span className="break-all text-[12px] text-muted-foreground">
                {row.userAgent ?? "—"}
              </span>
            </Field>
          </dl>
        </div>
      )}
    </Dialog>
  );
}

export default ErrorDetailDialog;