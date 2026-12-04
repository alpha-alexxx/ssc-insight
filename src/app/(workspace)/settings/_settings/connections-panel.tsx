"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Badge } from "@/components/badge";
import { Button } from "@/components/button";
import { Dialog } from "@/components/dialog";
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
import { cn } from "@/lib/utils";
import { PanelCard } from "./_lib/panel";

/**
 * Connections — the MCP access surface.
 *
 * A token is a bearer credential for one account, and this panel is the only
 * place it is ever shown: created once, displayed once, then reduced to its last
 * four characters forever. That is not a UI preference — the server stores a
 * SHA-256 digest, so it could not show the secret again even if it wanted to.
 *
 * The copy is deliberately specific about what a token can do: reads are
 * complete, writes are limited to the six non-destructive operations, and every
 * write needs the typed confirmation phrase. "How much control" is the question
 * a person asks before handing a bot a credential, so the answer belongs here
 * rather than in a README.
 */

/** Deterministic across server and client, unlike a locale default. */
const IST_DATE = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeZone: "Asia/Kolkata",
});

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return IST_DATE.format(date);
}

const SCOPE_LABEL: Record<McpTokenDto["scope"], string> = {
  read: "Read only",
  write: "Read & write",
};

/** Nothing to subscribe to: `location.origin` does not change in a session. */
const subscribeToNothing = () => () => {};

export function ConnectionsPanel() {
  const queryClient = useQueryClient();
  const { data, isPending, isError, error, refetch } = useQuery(
    connectionsQueryOptions,
  );

  // The origin is a client-only fact. Reading it through useSyncExternalStore
  // keeps server and first-client render identical ("" → "/api/mcp") and lets
  // React re-render with the real origin afterwards — no setState-in-effect,
  // and no hydration mismatch.
  const origin = useSyncExternalStore(
    subscribeToNothing,
    () => window.location.origin,
    () => "",
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [scope, setScope] = useState<McpTokenDto["scope"]>("read");
  const [expiry, setExpiry] = useState<"never" | "30" | "90" | "365">("never");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");

  const [created, setCreated] = useState<{
    secret: string;
    token: McpTokenDto;
  } | null>(null);

  const [pendingRevoke, setPendingRevoke] = useState<McpTokenDto | null>(null);
  const [revoking, setRevoking] = useState(false);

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

  const copy = useCallback(async (value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(`${label} copied`);
    } catch {
      toast.error("Could not copy. Select the text and copy it manually.");
    }
  }, []);

  const closeCreate = useCallback(() => {
    setCreateOpen(false);
    setCreateError("");
    setName("");
    setScope("read");
    setExpiry("never");
  }, []);

  const create = useCallback(async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setCreateError("Give the token a name so you can recognise it later.");
      return;
    }
    setCreating(true);
    setCreateError("");
    try {
      const result = await createConnectionRequest({
        name: trimmed,
        scope,
        ...(expiry === "never" ? {} : { expiresInDays: Number(expiry) }),
      });
      await queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      closeCreate();
      setCreated(result);
    } catch (e) {
      setCreateError(
        e instanceof Error ? e.message : "Could not create the token.",
      );
    } finally {
      setCreating(false);
    }
  }, [closeCreate, expiry, name, queryClient, scope]);

  const revoke = useCallback(async () => {
    if (!pendingRevoke) return;
    setRevoking(true);
    try {
      await revokeConnectionRequest(pendingRevoke.id);
      await queryClient.invalidateQueries({ queryKey: connectionKeys.all });
      toast.success(`${pendingRevoke.name} revoked`);
      setPendingRevoke(null);
    } catch (e) {
      toast.error(
        e instanceof Error ? e.message : "Could not revoke that token.",
      );
    } finally {
      setRevoking(false);
    }
  }, [pendingRevoke, queryClient]);

  const tokens = data?.tokens ?? [];

  return (
    <>
      <PanelCard
        icon="key"
        title="Connections"
        description="Give an MCP client — Claude Desktop, Cursor, your own bot — access to this account with a personal token."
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
        <div className="space-y-5">
          <section
            aria-labelledby="mcp-endpoint-heading"
            className="rounded-xl border border-border/70 bg-muted/30 p-3.5"
          >
            <h3
              id="mcp-endpoint-heading"
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Endpoint
            </h3>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-background px-2.5 py-1.5 font-mono text-[12px] text-foreground ring-1 ring-border">
                {endpoint}
              </code>
              <Button
                size="sm"
                variant="outline"
                icon={<Icon name="copy" size={13} />}
                onClick={() => void copy(endpoint, "Endpoint")}
              >
                Copy
              </Button>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-muted-foreground">
              Streamable HTTP, stateless. Send the token as{" "}
              <code className="font-mono text-[11.5px]">
                Authorization: Bearer …
              </code>
              . Reads cover analytics, mocks, the study plan, tasks, schedules,
              targets, the exam catalog and cloud files. Writes are limited to
              logging a mock, tasks, plan progress, schedule rows and targets —
              there is no delete — and every write needs you to type{" "}
              <strong className="font-semibold text-foreground">
                I confirm to Do it
              </strong>{" "}
              in the conversation.
            </p>
            <details className="mt-3">
              <summary className="cursor-pointer text-[12.5px] font-medium text-foreground">
                Client configuration
              </summary>
              <pre className="mt-2 overflow-x-auto rounded-lg bg-background p-2.5 font-mono text-[11.5px] leading-relaxed text-muted-foreground ring-1 ring-border">
                {snippet}
              </pre>
            </details>
          </section>

          <section aria-labelledby="mcp-tokens-heading">
            <h3
              id="mcp-tokens-heading"
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Active tokens
            </h3>

            {isPending ? (
              <p
                role="status"
                className="mt-2 text-[13px] text-muted-foreground"
              >
                Loading tokens…
              </p>
            ) : isError ? (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <p className="text-[13px] text-destructive">
                  {error instanceof Error
                    ? error.message
                    : "Could not load your tokens."}
                </p>
                <Button size="sm" variant="outline" onClick={() => void refetch()}>
                  Retry
                </Button>
              </div>
            ) : tokens.length === 0 ? (
              <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
                No tokens yet. Create one for each client you connect, so
                revoking one never disturbs the others.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-border/70">
                {tokens.map((token) => (
                  <li
                    key={token.id}
                    className="flex flex-wrap items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13.5px] font-medium text-foreground">
                          {token.name}
                        </span>
                        <Badge
                          size="sm"
                          tone={token.scope === "write" ? "warning" : "neutral"}
                        >
                          {SCOPE_LABEL[token.scope]}
                        </Badge>
                      </div>
                      <p className="mt-1 font-mono text-[11.5px] text-muted-foreground">
                        …{token.hint}
                      </p>
                      <p className="mt-1 text-[11.5px] text-muted-foreground">
                        Created {formatDate(token.createdAt)} · Last used{" "}
                        {formatDate(token.lastUsedAt)}
                        {token.expiresAt
                          ? ` · Expires ${formatDate(token.expiresAt)}`
                          : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setPendingRevoke(token)}
                    >
                      Revoke
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </PanelCard>

      {/* Create */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => (open ? setCreateOpen(true) : closeCreate())}
        title="New access token"
        description="Name it after the client that will use it. The secret is shown once, immediately after this step."
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={closeCreate} disabled={creating}>
              Cancel
            </Button>
            <Button loading={creating} disabled={creating} onClick={() => void create()}>
              Create token
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Name"
            placeholder="Claude Desktop"
            value={name}
            maxLength={80}
            autoFocus
            onChange={(event) => setName(event.target.value)}
            error={createError || undefined}
            onKeyDown={(event) => {
              if (event.key === "Enter") void create();
            }}
          />

          <fieldset className="space-y-2">
            <legend className="text-[12.5px] font-medium text-foreground">
              Access
            </legend>
            {(
              [
                {
                  value: "read" as const,
                  label: "Read only",
                  hint: "Everything above, nothing changes.",
                },
                {
                  value: "write" as const,
                  label: "Read & write",
                  hint: "Adds the six confirmed writes. Still no delete.",
                },
              ]
            ).map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 transition-colors",
                  scope === option.value
                    ? "border-primary/40 bg-primary/5"
                    : "border-border/70 hover:bg-accent/50",
                )}
              >
                <input
                  type="radio"
                  name="mcp-token-scope"
                  className="mt-0.5 accent-[var(--primary)]"
                  checked={scope === option.value}
                  onChange={() => setScope(option.value)}
                />
                <span className="min-w-0">
                  <span className="block text-[13px] font-medium text-foreground">
                    {option.label}
                  </span>
                  <span className="block text-[11.5px] text-muted-foreground">
                    {option.hint}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>

          <label className="block space-y-1.5">
            <span className="text-[12.5px] font-medium text-foreground">
              Expiry
            </span>
            <select
              value={expiry}
              onChange={(event) =>
                setExpiry(event.target.value as typeof expiry)
              }
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-[13px] text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              <option value="never">Never — until revoked</option>
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="365">1 year</option>
            </select>
          </label>
        </div>
      </Dialog>

      {/* The one and only look at the secret */}
      <Dialog
        open={created !== null}
        onOpenChange={(open) => !open && setCreated(null)}
        title="Copy this token now"
        description="It cannot be shown again — the server stores only a digest of it."
        size="sm"
        dismissible={false}
        footer={<Button onClick={() => setCreated(null)}>I have copied it</Button>}
      >
        {created ? (
          <div className="space-y-3">
            <div className="flex items-start gap-2">
              <code className="min-w-0 flex-1 break-all rounded-lg bg-muted/60 px-2.5 py-2 font-mono text-[12px] text-foreground ring-1 ring-border">
                {created.secret}
              </code>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                icon={<Icon name="copy" size={13} />}
                onClick={() => void copy(created.secret, "Token")}
              >
                Copy token
              </Button>
            </div>
            <p className="text-[12px] leading-relaxed text-muted-foreground">
              Paste it into your MCP client&apos;s{" "}
              <code className="font-mono text-[11.5px]">
                Authorization
              </code>{" "}
              header as{" "}
              <code className="font-mono text-[11.5px]">
                Bearer ssc_mcp_…{created.token.hint}
              </code>
              . If it leaks, revoke it here — every other token keeps working.
            </p>
          </div>
        ) : null}
      </Dialog>

      {/* Revoke */}
      <Dialog
        open={pendingRevoke !== null}
        onOpenChange={(open) => !open && setPendingRevoke(null)}
        title="Revoke this token?"
        description={
          pendingRevoke
            ? `“${pendingRevoke.name}” stops working immediately. Any client using it will start getting 401s.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPendingRevoke(null)}
              disabled={revoking}
            >
              Keep it
            </Button>
            <Button
              variant="destructive"
              loading={revoking}
              disabled={revoking}
              onClick={() => void revoke()}
            >
              Revoke token
            </Button>
          </>
        }
      />
    </>
  );
}
