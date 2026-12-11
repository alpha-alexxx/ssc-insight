"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/badge";
import { Button } from "@/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/dialog";
import { Icon } from "@/components/icon";
import { Input } from "@/components/input";
import { toast } from "@/components/toast-stack";
import {
  connectionKeys,
  connectionsQueryOptions,
  createConnectionRequest,
  revokeConnectionRequest,
  type McpTokenDto,
} from "@/lib/queries/connections";
import { CONFIRM_PHRASE } from "@/lib/mcp/phrase";
import { cn } from "@/lib/utils";
import { PanelCard } from "./_lib/panel";

/* ──────────────────────────────────────────────────────────────────
   Constants & helpers
   ────────────────────────────────────────────────────────────────── */

const IST_DATE = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? "—" : IST_DATE.format(d);
}

const SCOPE_LABEL: Record<McpTokenDto["scope"], string> = {
  read: "Read",
  write: "Read + Write",
};

const EXPIRY_OPTIONS = [
  { value: "never" as const, label: "Never" },
  { value: "30" as const, label: "30 d" },
  { value: "90" as const, label: "90 d" },
  { value: "365" as const, label: "1 yr" },
] as const;

const subscribeToNothing = () => () => {};

/* ──────────────────────────────────────────────────────────────────
   Endpoint bar — compact by default, details on demand
   ────────────────────────────────────────────────────────────────── */

function EndpointBar({
  endpoint,
  snippet,
  onCopy,
}: {
  endpoint: string;
  snippet: string;
  onCopy: (text: string, label: string) => void;
}) {
  return (
    <section aria-labelledby="ep-heading" className="space-y-2">
      <h3
        id="ep-heading"
        className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
      >
        Endpoint
      </h3>

      <div className="flex items-center gap-2">
        <code className="min-w-0 flex-1 truncate rounded-lg bg-muted/50 px-3 py-2 font-mono text-[12.5px] text-foreground ring-1 ring-inset ring-border">
          {endpoint}
        </code>
        <Button
          size="sm"
          variant="outline"
          icon={<Icon name="copy" size={13} />}
          onClick={() => onCopy(endpoint, "Endpoint")}
        >
          Copy
        </Button>
      </div>

      <details className="group">
        <summary className="cursor-pointer select-none text-[12px] font-medium text-muted-foreground transition-colors hover:text-foreground">
          What can a token do?
        </summary>

        <div className="mt-3 space-y-3 rounded-xl border border-border/60 bg-muted/20 p-4 text-[12px] leading-relaxed text-muted-foreground">
          <div className="grid gap-2 sm:grid-cols-2">
            <div>
              <p className="font-medium text-foreground">Reads — full access</p>
              <p className="mt-0.5">
                Analytics, mocks, study plan, tasks, schedules, targets, exam catalog, cloud files.
              </p>
            </div>
            <div>
              <p className="font-medium text-foreground">Writes — six operations, no delete</p>
              <p className="mt-0.5">
                Log a mock, tasks, plan progress, schedule rows, targets. Every write requires
                typing{" "}
                <code className="font-mono text-[11px] font-semibold text-foreground">
                  {CONFIRM_PHRASE}
                </code>{" "}
                in the conversation (case-sensitive).
              </p>
            </div>
          </div>

          <div>
            <p className="mb-1.5 font-medium text-foreground">Client config</p>
            <pre className="overflow-x-auto rounded-lg bg-background p-3 font-mono text-[11px] leading-relaxed ring-1 ring-inset ring-border">
              {snippet}
            </pre>
          </div>
        </div>
      </details>
    </section>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Token row — single aligned row, not a stacked card
   ────────────────────────────────────────────────────────────────── */

function TokenRow({ token, onRevoke }: { token: McpTokenDto; onRevoke: (t: McpTokenDto) => void }) {
  return (
    <div className="group grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-border/50 py-3 last:border-b-0 sm:grid-cols-[1fr_120px_160px_auto]">
      {/* Name + scope */}
      <div className="min-w-0">
        <span className="truncate text-[13px] font-medium text-foreground">{token.name}</span>
        <Badge size="sm" tone={token.scope === "write" ? "warning" : "neutral"} className="ml-2">
          {SCOPE_LABEL[token.scope]}
        </Badge>
      </div>

      {/* Hint */}
      <span className="hidden font-mono text-[11px] text-muted-foreground sm:block">
        …{token.hint}
      </span>

      {/* Dates */}
      <span className="hidden text-[11px] text-muted-foreground sm:block">
        {formatDate(token.createdAt)}
        {token.lastUsedAt ? ` · used ${formatDate(token.lastUsedAt)}` : ""}
      </span>

      {/* Revoke */}
      <Button
        size="sm"
        variant="ghost"
        className="justify-self-end text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:text-destructive"
        onClick={() => onRevoke(token)}
      >
        Revoke
      </Button>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Token list — table header + rows, or actionable empty state
   ────────────────────────────────────────────────────────────────── */

function TokenList({
  tokens,
  isPending,
  isError,
  error,
  onRetry,
  onRevoke,
  onCreate,
}: {
  tokens: McpTokenDto[];
  isPending: boolean;
  isError: boolean;
  error: Error | null;
  onRetry: () => void;
  onRevoke: (t: McpTokenDto) => void;
  onCreate: () => void;
}) {
  if (isPending) {
    return (
      <div role="status" className="flex items-center gap-2 py-8 text-[13px] text-muted-foreground">
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-muted-foreground/25 border-t-muted-foreground" />
        Loading tokens…
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3">
        <p className="flex-1 text-[13px] text-destructive">
          {error?.message ?? "Could not load tokens."}
        </p>
        <Button size="sm" variant="outline" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  if (tokens.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-10 text-center">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-muted/60">
          <Icon name="key" size={18} className="text-muted-foreground" />
        </div>
        <p className="max-w-xs text-[13px] text-muted-foreground">
          No tokens yet. Create one per client so revoking never disturbs the others.
        </p>
        <Button size="sm" onClick={onCreate}>
          Create your first token
        </Button>
      </div>
    );
  }

  return (
    <div>
      {/* Table header */}
      <div className="hidden grid-cols-[1fr_120px_160px_auto] gap-x-4 border-b border-border pb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground sm:grid">
        <span>Name</span>
        <span>Key</span>
        <span>Activity</span>
        <span />
      </div>

      {tokens.map((t) => (
        <TokenRow key={t.id} token={t} onRevoke={onRevoke} />
      ))}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Create dialog
   ────────────────────────────────────────────────────────────────── */

function CreateTokenDialog({
  open,
  onClose,
  onSubmit,
  creating,
  error,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (opts: { name: string; scope: McpTokenDto["scope"]; expiresInDays?: number }) => void;
  creating: boolean;
  error: string;
}) {
  const [name, setName] = useState("");
  const [scope, setScope] = useState<McpTokenDto["scope"]>("read");
  const [expiry, setExpiry] = useState<string>("never");

  const reset = useCallback(() => {
    setName("");
    setScope("read");
    setExpiry("never");
  }, []);

  const handleClose = useCallback(() => {
    reset();
    onClose();
  }, [reset, onClose]);

  const handleSubmit = useCallback(() => {
    const trimmed = name.trim();
    if (!trimmed) return;
    onSubmit({
      name: trimmed,
      scope,
      ...(expiry !== "never" ? { expiresInDays: Number(expiry) } : {}),
    });
  }, [name, scope, expiry, onSubmit]);

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? undefined : handleClose())}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>New access token</DialogTitle>
          <DialogDescription>The secret is shown once, right after creation.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-5">
            <Input
              label="Name"
              placeholder="e.g. Claude Desktop"
              value={name}
              maxLength={80}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              error={error || undefined}
              onKeyDown={(e) => {
                if (e.key === "Enter" && name.trim()) handleSubmit();
              }}
            />

            {/* Scope toggle */}
            <fieldset className="space-y-1.5">
              <legend className="text-[12px] font-medium text-foreground">Access</legend>
              <div className="inline-flex rounded-lg border border-border/70 p-0.5">
                {(["read", "write"] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={cn(
                      "rounded-md px-4 py-1.5 text-[12.5px] font-medium transition-colors",
                      scope === s
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                    onClick={() => setScope(s)}
                  >
                    {SCOPE_LABEL[s]}
                  </button>
                ))}
              </div>
              {scope === "write" && (
                <p className="text-[11px] text-muted-foreground">
                  Adds six confirmed writes. Every write still requires{" "}
                  <code className="font-mono text-[10.5px]">{CONFIRM_PHRASE}</code>.
                </p>
              )}
            </fieldset>

            {/* Expiry pills */}
            <fieldset className="space-y-1.5">
              <legend className="text-[12px] font-medium text-foreground">Expiry</legend>
              <div className="flex gap-1.5">
                {EXPIRY_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors",
                      expiry === o.value
                        ? "border-primary/40 bg-primary/5 text-foreground"
                        : "border-border/60 text-muted-foreground hover:border-border hover:text-foreground",
                    )}
                    onClick={() => setExpiry(o.value)}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </fieldset>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={creating}>
            Cancel
          </Button>
          <Button loading={creating} disabled={creating || !name.trim()} onClick={handleSubmit}>
            Create
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Secret dialog — the one moment that matters
   ────────────────────────────────────────────────────────────────── */

function SecretDialog({
  secret,
  hint,
  onCopy,
  onDismiss,
}: {
  secret: string;
  hint: string;
  onCopy: (text: string, label: string) => void;
  onDismiss: () => void;
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onDismiss()}>
      <DialogContent size="sm" dismissible={false}>
        <DialogHeader>
          <DialogTitle>Token created</DialogTitle>
          <DialogDescription>Copy it now. It will never be shown again.</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="space-y-4">
            {/* Inverted token display */}
            <div className="rounded-xl bg-foreground p-4">
              <code className="block break-all font-mono text-[13px] leading-relaxed text-background">
                {secret}
              </code>
            </div>

            <Button
              variant="outline"
              className="w-full"
              icon={<Icon name="copy" size={14} />}
              onClick={() => onCopy(secret, "Token")}
            >
              Copy to clipboard
            </Button>

            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Use it as <code className="font-mono text-[11px]">Bearer ssc_mcp_…{hint}</code> in the{" "}
              <code className="font-mono text-[11px]">Authorization</code> header. If it leaks,
              revoke it from this panel.
            </p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button className="w-full" onClick={onDismiss}>
            Done — I&#39;ve saved it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Revoke dialog
   ────────────────────────────────────────────────────────────────── */

function RevokeDialog({
  token,
  revoking,
  onConfirm,
  onCancel,
}: {
  token: McpTokenDto | null;
  revoking: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Dialog open={token !== null} onOpenChange={(o) => !o && onCancel()}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Revoke token</DialogTitle>
          <DialogDescription>
            {token
              ? `"${token.name}" will stop working immediately. Clients using it will receive 401 errors.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onCancel} disabled={revoking}>
            Keep
          </Button>
          <Button variant="destructive" loading={revoking} disabled={revoking} onClick={onConfirm}>
            Revoke
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ──────────────────────────────────────────────────────────────────
   Main panel
   ────────────────────────────────────────────────────────────────── */

export function ConnectionsPanel() {
  const queryClient = useQueryClient();
  const { data, isPending, isError, error, refetch } = useQuery(connectionsQueryOptions);

  const origin = useSyncExternalStore(
    subscribeToNothing,
    () => window.location.origin,
    () => "",
  );

  const endpoint = origin ? `${origin}/api/mcp` : "/api/mcp";

  const snippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            "ssc-insight": {
              url: endpoint,
              headers: { Authorization: "Bearer ssc_mcp_…" },
            },
          },
        },
        null,
        2,
      ),
    [endpoint],
  );

  /* ── state ── */
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [created, setCreated] = useState<{
    secret: string;
    token: McpTokenDto;
  } | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<McpTokenDto | null>(null);
  const [revoking, setRevoking] = useState(false);

  /* ── actions ── */
  const copy = useCallback(async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy — select the text manually.");
    }
  }, []);

  const handleCreate = useCallback(
    async (opts: { name: string; scope: McpTokenDto["scope"]; expiresInDays?: number }) => {
      setCreating(true);
      setCreateError("");
      try {
        const result = await createConnectionRequest(opts);
        await queryClient.invalidateQueries({ queryKey: connectionKeys.all });
        setCreateOpen(false);
        setCreated(result);
      } catch (e) {
        setCreateError(e instanceof Error ? e.message : "Could not create the token.");
      } finally {
        setCreating(false);
      }
    },
    [queryClient],
  );

  const handleRevoke = useCallback(async () => {
    if (!pendingRevoke) return;
    setRevoking(true);
    try {
      await revokeConnectionRequest(pendingRevoke.id);
      await queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      toast.success(`${pendingRevoke.name} revoked`);
      setPendingRevoke(null);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not revoke that token.");
    } finally {
      setRevoking(false);
    }
  }, [pendingRevoke, queryClient]);

  const tokens = data?.tokens ?? [];

  /* ── render ── */
  return (
    <>
      <PanelCard
        icon="key"
        title="Connections"
        description="Give an MCP client access to this account with a personal bearer token."
        action={
          <Button
            size="sm"
            icon={<Icon name="plus" size={14} />}
            onClick={() => setCreateOpen(true)}
          >
            New token
          </Button>
        }
      >
        <div className="space-y-8">
          <EndpointBar endpoint={endpoint} snippet={snippet} onCopy={copy} />

          <section aria-labelledby="tokens-heading">
            <div className="mb-2 flex items-baseline gap-2">
              <h3
                id="tokens-heading"
                className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Tokens
              </h3>
              {tokens.length > 0 && (
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {tokens.length}
                </span>
              )}
            </div>

            <TokenList
              tokens={tokens}
              isPending={isPending}
              isError={isError}
              error={error}
              onRetry={() => void refetch()}
              onRevoke={setPendingRevoke}
              onCreate={() => setCreateOpen(true)}
            />
          </section>
        </div>
      </PanelCard>

      <CreateTokenDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError("");
        }}
        onSubmit={handleCreate}
        creating={creating}
        error={createError}
      />

      {created && (
        <SecretDialog
          secret={created.secret}
          hint={created.token.hint}
          onCopy={copy}
          onDismiss={() => setCreated(null)}
        />
      )}

      <RevokeDialog
        token={pendingRevoke}
        revoking={revoking}
        onConfirm={() => void handleRevoke()}
        onCancel={() => setPendingRevoke(null)}
      />
    </>
  );
}
