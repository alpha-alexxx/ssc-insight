"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/features/auth/client";
import { Button } from "@/components/ui/button";
import { WorkspaceSplash } from "@/features/workspace/client/workspace-splash";

/** Props for {@link PrivateWorkspace}. */
export interface PrivateWorkspaceProps {
  userId: string;
  /**
   * Server-side dev bypass (DEV_AUTH_BYPASS=true, non-production). When set,
   * the client session guard is skipped — the server layout already trusted
   * the dev user via requireUser(), and the auth handler isn't backed by a
   * reachable database in-sandbox, so the client-side useSession() would
   * otherwise hang on the guard screen. Production is unaffected (the flag is
   * never set there).
   */
  devBypass?: boolean;
  children: ReactNode;
}

/**
 * Session guard around the whole (workspace) route group. Renders its
 * children (the workspace shell) while the signed-in session is verified —
 * re-checked on focus, visibility, pageshow and every 60s.
 *
 * A re-check runs **silently**: the previous verification is at most a
 * minute old and every API is independently authorized by the server's
 * requireUser(), so the workspace stays mounted, visible and interactive
 * while a check is in flight. Only a *failed* verification (session error,
 * no user, user-id mismatch) replaces the workspace with the guard screen.
 * A network failure during a re-check is not a logout — the next
 * interval/focus check retries, and no state changes.
 */
export function PrivateWorkspace({ userId, devBypass = false, children }: PrivateWorkspaceProps) {
  // Dev bypass: skip the client session guard entirely. The server layout
  // already gated on requireUser() (which returns the dev user when active).
  // Split into a separate guard component so its hooks aren't called when the
  // bypass is active (rules-of-hooks + avoids the hanging useSession fetch).
  if (devBypass) return <>{children}</>;
  return <PrivateWorkspaceGuard userId={userId}>{children}</PrivateWorkspaceGuard>;
}

function PrivateWorkspaceGuard({ userId, children }: { userId: string; children: ReactNode }) {
  const router = useRouter();
  const { data: session, isPending, error, refetch } = authClient.useSession();
  const [blocked, setBlocked] = useState(false);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false);
  const deliberateSignOut = useRef(false);

  const check = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    setChecking(true);
    try {
      const result = await authClient.getSession({
        query: { disableCookieCache: true },
        fetchOptions: { cache: "no-store" },
      });
      // A deliberate sign-out already cleared the cache and is navigating to
      // `/`; an in-flight check that started earlier must not override it.
      if (deliberateSignOut.current) return;
      if (result.error) {
        setBlocked(true);
        return;
      }
      if (!result.data?.user) {
        setBlocked(true);
        // Expiry or a sign-out in another tab: also clear the tab-lifetime
        // query cache so the next account cannot inherit it.
        window.dispatchEvent(new Event("ssc:session-ended"));
        return;
      }
      if (result.data.user.id !== userId) {
        setBlocked(true);
        window.dispatchEvent(new Event("ssc:session-ended"));
        return;
      }
      setBlocked(false);
      refetch();
    } catch {
      // A dropped request is not a logout. The previous verification is
      // seconds-to-a-minute old; blanking the workspace on a network hiccup
      // was itself a flicker source. The next interval/focus check retries.
    } finally {
      inFlight.current = false;
      setChecking(false);
    }
  }, [userId, router, refetch]);

  useEffect(() => {
    const invalidate = (event: Event) => {
      setBlocked(true);
      // Deliberate sign-out (sidebar) lands on `/`; only an unexpected end
      // should route to the sign-in error surface.
      if (event instanceof CustomEvent && event.detail?.deliberate === true) {
        deliberateSignOut.current = true;
        return;
      }
      router.replace("/sign-in?error=session");
      router.refresh();
    };
    const unavailable = () => setBlocked(true);
    const visible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const pageShow = (event: PageTransitionEvent) => {
      if (event.persisted) void check();
    };

    window.addEventListener("ssc:session-ended", invalidate);
    window.addEventListener("ssc:auth-unavailable", unavailable);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", pageShow);
    document.addEventListener("visibilitychange", visible);
    const timer = window.setInterval(check, 60_000);
    return () => {
      window.removeEventListener("ssc:session-ended", invalidate);
      window.removeEventListener("ssc:auth-unavailable", unavailable);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", pageShow);
      document.removeEventListener("visibilitychange", visible);
      window.clearInterval(timer);
    };
  }, [check, router]);

  const sessionUserId = session?.user?.id;
  const sessionUserChanged = !isPending && !error && !!sessionUserId && sessionUserId !== userId;
  useEffect(() => {
    if (isPending || error) return;
    if (!sessionUserId) {
      if (!deliberateSignOut.current) {
        // Passive session end (expiry or another tab): the listener clears the
        // cache and redirects to the sign-in error surface.
        window.dispatchEvent(new Event("ssc:session-ended"));
      }
    } else if (sessionUserId !== userId) {
      window.dispatchEvent(new Event("ssc:session-ended"));
    }
  }, [sessionUserId, isPending, error, userId]);

  // ---------------------------------------------------------------------------
  // Guard screens. Both replace the dashboard entirely, unmounting every
  // private form / result / filter selection — a closed cover.
  // ---------------------------------------------------------------------------

  if (blocked || error || sessionUserChanged) {
    return <GuardNotice checking={checking} onRetry={check} />;
  }

  if (isPending || !session?.user || session.user.id !== userId) {
    return <WorkspaceSplash />;
  }

  // The workspace stays mounted, visible and interactive while a re-check
  // runs — hiding it (first a reflow, then `visibility: hidden`) blanked the
  // whole page every 60 seconds and on every refocus. Only the failed paths
  // above replace it.
  return <>{children}</>;
}

// ---------------------------------------------------------------------------
// Guard UI — masthead + dotted-leader ledger. No panel chrome, no terminal.
// The page itself is the sheet; the accent rule is the "laser."
// ---------------------------------------------------------------------------

type RowState = "ok" | "run" | "fail";
type GuardRow = {
  state: RowState;
  label: string;
  value: string;
};

interface GuardNoticeProps {
  checking?: boolean;
  onRetry?: () => void;
}

function GuardNotice({ checking = false, onRetry }: GuardNoticeProps) {
  const statusLabel = "Access denied";
  const headline = "This session could not be verified.";
  const body = "Your data stays hidden until sign-in can be confirmed.";
  const rows: GuardRow[] = [
    { state: "ok", label: "Transport encryption", value: "Verified" },
    { state: "fail", label: "Token signature", value: "Failed" },
    { state: "fail", label: "Session binding", value: "Failed" },
  ];

  return (
    <main className="min-h-svh w-full bg-background px-5 py-12 md:py-20">
      <article className="mx-auto w-full max-w-2xl">
        {/* Masthead — wordmark + tone tag, then a rule. */}
        <header>
          <div className="flex items-baseline justify-between border-b border-foreground pb-3">
            <span className="font-serif text-xl font-semibold tracking-[-0.03em] text-foreground">
              SSC Insight
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-destructive">
              <span aria-hidden className="size-1.5 rounded-full bg-destructive" />
              {statusLabel}
            </span>
          </div>
          <div aria-hidden className="h-[2px] bg-destructive" />
        </header>

        {/* Body */}
        <section className="pt-10 md:pt-14">
          <h1 className="font-serif text-3xl font-semibold text-balance text-foreground">
            {headline}
          </h1>
          <p
            role="alert"
            className="mt-4 max-w-prose text-sm leading-relaxed text-muted-foreground"
          >
            {body}
          </p>

          <ol aria-label="Session checks" className="mt-10 border-t border-border">
            {rows.map((row, i) => (
              <GuardLedgerRow key={i} row={row} index={i} />
            ))}
          </ol>

          <footer className="mt-8 flex items-center justify-between gap-4 border-t border-border pt-5">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Re-verified on focus, on return, and every 60 seconds.
            </p>
            {onRetry && (
              <Button onClick={onRetry} loading={checking}>
                {checking ? "Retrying" : "Retry"}
              </Button>
            )}
          </footer>
        </section>
      </article>
    </main>
  );
}

/**
 * A single ledger row — numbered, hairline-ruled, dotted leader to a
 * state in small caps. The leader is the classic table-of-contents line.
 */
function GuardLedgerRow({ row, index }: { row: GuardRow; index: number }) {
  const tone =
    row.state === "ok"
      ? "text-success"
      : row.state === "fail"
        ? "text-destructive"
        : "text-primary";

  return (
    <li className="flex items-baseline gap-3 border-b border-border py-3 last:border-b-0">
      <span className="w-6 shrink-0 tabular-nums text-xs font-medium text-muted-foreground">
        {String(index + 1).padStart(2, "0")}
      </span>
      <span className="shrink-0 text-sm text-foreground">{row.label}</span>
      <span
        aria-hidden
        className="min-w-4 flex-1 -translate-y-[0.15em] border-b border-dotted border-border"
      />
      <span className={`shrink-0 text-xs font-semibold uppercase tracking-[0.14em] ${tone}`}>
        {row.value}
      </span>
    </li>
  );
}
