"use client";

import type { ReactNode } from "react";
import { ApiError } from "@/platform/http/browser-api-client";
import { errorSeverityTone, errorSourceLabel } from "./error-log-model";
import { Accordion } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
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
import { PlainIcon } from "@/components/ui/icon";
import { useErrorLogDetail } from "./use-error-log-data";

interface ErrorDetailDialogProps {
  errorId: string;
  onClose: () => void;
  onResolve: (id: string, resolved: boolean) => void;
  onDelete: (id: string) => void;
  formatDate: (value: string) => string;
  isResolving?: boolean;
  isDeleting?: boolean;
  mutationError?: string | null;
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="mt-1 min-w-0 break-words text-[13px] text-foreground [overflow-wrap:anywhere]">
        {children}
      </dd>
    </div>
  );
}

function DetailLoading() {
  return (
    <div
      role="status"
      aria-busy="true"
      className="flex min-h-28 items-center justify-center py-6 text-sm text-muted-foreground"
    >
      Loading error details…
    </div>
  );
}

function DetailFailure({ notFound, error }: { notFound: boolean; error: unknown }) {
  const message = notFound
    ? "This error group is no longer available. It may have been deleted or is no longer visible to this account."
    : error instanceof ApiError
      ? error.message
      : "The error details could not be loaded right now.";

  return (
    <div
      role="alert"
      className="space-y-2 rounded-[var(--radius-card)] bg-destructive/10 px-4 py-4 text-sm text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_25%,transparent)]"
    >
      <p className="font-medium text-destructive">
        {notFound ? "Error details unavailable" : "Couldn’t load error details"}
      </p>
      <p className="leading-relaxed text-muted-foreground">{message}</p>
      <p className="text-xs text-muted-foreground">Try again, or close this inspector.</p>
    </div>
  );
}

/**
 * The full record behind one row: the message, stack, request context and
 * timestamps that produced it. Long diagnostic text stays in bounded regions
 * so it can be selected and copied without widening the dialog.
 */
export function ErrorDetailDialog({
  errorId,
  onClose,
  onResolve,
  onDelete,
  formatDate,
  isResolving = false,
  isDeleting = false,
  mutationError = null,
}: ErrorDetailDialogProps) {
  const detailQuery = useErrorLogDetail(errorId);
  const { data: row, error, isLoading, isFetching, refetch } = detailQuery;
  const notFound =
    error instanceof ApiError && (error.status === 404 || error.code === "NOT_FOUND");
  const hasFailure = Boolean(error) || (!isLoading && !row);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent size="lg">
        <DialogHeader>
          <DialogTitle>Error details</DialogTitle>
          <DialogDescription>
            Inspect the captured failure, request context, and diagnostic trace.
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {isLoading && !row ? (
            <DetailLoading />
          ) : hasFailure && !row ? (
            <DetailFailure notFound={notFound} error={error} />
          ) : row ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={errorSeverityTone(row.severity)} size="sm">
                  {row.severity.charAt(0).toUpperCase() + row.severity.slice(1)}
                </Badge>
                <Badge tone="neutral" outline size="sm">
                  {errorSourceLabel(row.type)}
                </Badge>
                <Badge tone={row.resolved ? "success" : "warning"} size="sm">
                  {row.resolved ? "Resolved" : "Open"}
                </Badge>
                {row.code ? (
                  <Badge tone="neutral" outline size="sm">
                    {row.code}
                  </Badge>
                ) : null}
              </div>

              {mutationError ? (
                <div
                  role="alert"
                  className="rounded-[var(--radius-card)] bg-destructive/10 px-3 py-2.5 text-[13px] leading-relaxed text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_25%,transparent)]"
                >
                  {mutationError} Try the action again when you’re ready.
                </div>
              ) : null}

              <section aria-labelledby="error-detail-message-heading" className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3
                    id="error-detail-message-heading"
                    className="font-serif text-base font-medium tracking-[-0.01em] text-foreground"
                  >
                    Message
                  </h3>
                  <CopyButton
                    text={row.message}
                    label="Copy message"
                    copiedLabel="Message copied"
                    errorLabel="Copy failed"
                    showLabel
                    size="md"
                    variant="outline"
                    className="min-h-11 sm:min-h-9"
                  />
                </div>
                <p className="mt-2 min-w-0 whitespace-pre-wrap break-words rounded-[var(--radius-card)] bg-muted/60 px-3.5 py-3 font-mono text-[12.5px] leading-relaxed text-foreground [overflow-wrap:anywhere]">
                  {row.message}
                </p>
              </section>

              <section aria-labelledby="error-detail-facts-heading" className="min-w-0">
                <h3
                  id="error-detail-facts-heading"
                  className="font-serif text-base font-medium tracking-[-0.01em] text-foreground"
                >
                  Record facts
                </h3>
                <dl className="mt-3 grid min-w-0 gap-x-5 gap-y-3 rounded-[var(--radius-card)] bg-secondary/50 p-3.5 sm:grid-cols-2">
                  <Fact label="Request method">
                    {row.requestMethod ? (
                      <code className="font-mono text-[12px]">{row.requestMethod}</code>
                    ) : (
                      "—"
                    )}
                  </Fact>
                  <Fact label="Request path">
                    {row.requestPath ? (
                      <code className="font-mono text-[12px]">{row.requestPath}</code>
                    ) : (
                      "—"
                    )}
                  </Fact>
                  <Fact label="Occurrences">
                    <span className="tabular-nums">
                      {row.occurrenceCount.toLocaleString("en-IN")}
                    </span>
                  </Fact>
                  <Fact label="First seen">{formatDate(row.firstSeenAt)}</Fact>
                  <Fact label="Last seen">{formatDate(row.lastSeenAt)}</Fact>
                  <Fact label="Resolved at">
                    {row.resolvedAt ? formatDate(row.resolvedAt) : "—"}
                  </Fact>
                </dl>
              </section>

              {row.stackTrace ? (
                <section aria-labelledby="error-detail-trace-heading" className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3
                      id="error-detail-trace-heading"
                      className="font-serif text-base font-medium tracking-[-0.01em] text-foreground"
                    >
                      Stack trace
                    </h3>
                    <CopyButton
                      text={row.stackTrace}
                      label="Copy stack trace"
                      copiedLabel="Stack trace copied"
                      errorLabel="Copy failed"
                      showLabel
                      size="md"
                      variant="outline"
                      className="min-h-11 sm:min-h-9"
                    />
                  </div>
                  <pre
                    role="region"
                    aria-labelledby="error-detail-trace-heading"
                    tabIndex={0}
                    className="mt-2 max-h-72 min-w-0 max-w-full overflow-auto rounded-[var(--radius-card)] bg-muted/60 p-3.5 font-mono text-xs leading-relaxed text-muted-foreground outline-none selection:bg-primary/20 focus-visible:ring-2 focus-visible:ring-ring [overflow-wrap:anywhere]"
                  >
                    <code className="whitespace-pre-wrap break-words">{row.stackTrace}</code>
                  </pre>
                </section>
              ) : null}

              <Accordion
                type="single"
                defaultValue={[]}
                variant="rows"
                items={[
                  {
                    value: "technical-context",
                    title: "Technical context",
                    content: (
                      <dl className="grid min-w-0 gap-3 pt-1 sm:grid-cols-2">
                        <Fact label="Fingerprint">
                          <code className="font-mono text-xs text-muted-foreground">
                            {row.fingerprint}
                          </code>
                        </Fact>
                        <Fact label="User agent">
                          {row.userAgent ? (
                            <span className="text-[12px] text-muted-foreground">
                              {row.userAgent}
                            </span>
                          ) : (
                            "—"
                          )}
                        </Fact>
                      </dl>
                    ),
                  },
                ]}
              />
            </div>
          ) : null}
        </DialogBody>
        <DialogFooter>
          {!row ? (
            <>
              <DialogClose asChild>
                <Button variant="outline" className="min-h-11 sm:min-h-9">
                  Close
                </Button>
              </DialogClose>
              <Button
                variant="primary"
                onClick={() => void refetch()}
                disabled={isFetching}
                className="min-h-11 sm:min-h-9"
              >
                {isFetching ? "Retrying…" : "Retry"}
              </Button>
            </>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => onDelete(row.id)}
                disabled={isDeleting || isResolving}
                className="min-h-11 gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive sm:min-h-9"
              >
                <PlainIcon name="trash" size={14} />
                {isDeleting ? "Deleting…" : "Delete"}
              </Button>
              <Button
                variant={row.resolved ? "outline" : "primary"}
                onClick={() => onResolve(row.id, !row.resolved)}
                disabled={isResolving || isDeleting}
                className="min-h-11 gap-2 sm:min-h-9"
              >
                <PlainIcon name={row.resolved ? "refresh" : "check"} size={14} />
                {isResolving
                  ? row.resolved
                    ? "Reopening…"
                    : "Resolving…"
                  : row.resolved
                    ? "Reopen"
                    : "Mark resolved"}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default ErrorDetailDialog;
