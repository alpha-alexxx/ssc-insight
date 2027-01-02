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
  const [reason, setReason] = useState<GuardReason>("unavailable");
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
        setReason("unavailable");
        setBlocked(true);
        return;
      }
      if (!result.data?.user) {
        setReason("expired");
        setBlocked(true);
        // Expiry or a sign-out in another tab: also clear the tab-lifetime
        // query cache so the next account cannot inherit it.
        window.dispatchEvent(new Event("ssc:session-ended"));
        return;
      }
      if (result.data.user.id !== userId) {
        setReason("switched");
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
  }, [userId, refetch]);

  useEffect(() => {
    const invalidate = (event: Event) => {
      setBlocked(true);
      // A check that found another account already said so.
      setReason((current) => (current === "switched" ? current : "expired"));
      // Deliberate sign-out (sidebar) lands on `/`; only an unexpected end
      // should route to the sign-in error surface.
      if (event instanceof CustomEvent && event.detail?.deliberate === true) {
        deliberateSignOut.current = true;
        setReason("signing-out");
        return;
      }
      router.replace("/sign-in?error=session");
      router.refresh();
    };
    const unavailable = () => {
      // A sign-out already in progress keeps its own message.
      if (deliberateSignOut.current) return;
      setReason("unavailable");
      setBlocked(true);
    };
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
    return (
      <GuardNotice
        reason={sessionUserChanged ? "switched" : blocked ? reason : "unavailable"}
        checking={checking}
        onRetry={check}
      />
    );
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
// Guard UI. One honest sentence per cause: the client knows why it stopped
// (no answer, no session, another account), and nothing about tokens.
// ---------------------------------------------------------------------------

type GuardReason = "unavailable" | "expired" | "switched" | "signing-out";

const GUARD_COPY: Record<
  Exclude<GuardReason, "signing-out">,
  { label: string; headline: string; body: string }
> = {
  unavailable: {
    label: "Can't confirm sign-in",
    headline: "We couldn't confirm your sign-in.",
    body: "The sign-in service didn't answer. Your saved work is safe, and it stays hidden until we can confirm it's you. Try again, or sign in from the start.",
  },
  expired: {
    label: "Signed out",
    headline: "Your session has ended.",
    body: "Sign in again to get back to your workspace. Your saved work is still there.",
  },
  switched: {
    label: "Account changed",
    headline: "A different account is signed in.",
    body: "This tab belonged to another account, so it was closed. Sign in to choose the account you want to use.",
  },
};

interface GuardNoticeProps {
  reason: GuardReason;
  checking?: boolean;
  onRetry: () => void;
}

function GuardNotice({ reason, checking = false, onRetry }: GuardNoticeProps) {
  if (reason === "signing-out") {
    return (
      <main className="grid min-h-svh place-items-center bg-background px-5 py-12">
        <p role="status" className="text-sm text-muted-foreground">
          Logging you out…
        </p>
      </main>
    );
  }
  const copy = GUARD_COPY[reason];
  const canRetry = reason === "unavailable";

  return (
    <main className="min-h-svh w-full bg-background px-5 py-12 md:py-20">
      <article className="mx-auto w-full max-w-2xl">
        <header className="flex items-baseline justify-between gap-region border-b border-foreground pb-3">
          <span className="font-serif text-xl font-semibold tracking-[-0.03em] text-foreground">
            SSC Insight
          </span>
          <span className="text-xs font-medium text-muted-foreground">{copy.label}</span>
        </header>

        <section className="pt-10 md:pt-14">
          <h1 className="font-serif text-3xl font-semibold text-balance text-foreground">
            {copy.headline}
          </h1>
          <p
            role="alert"
            className="mt-4 max-w-prose text-sm leading-relaxed text-muted-foreground"
          >
            {copy.body}
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-related">
            {canRetry ? (
              <Button onClick={onRetry} loading={checking} statusLabels={{ pending: "Checking" }}>
                Try again
              </Button>
            ) : null}
            {/* A full load: the next account must not inherit this tab's memory. */}
            <Button
              variant={canRetry ? "outline" : "primary"}
              onClick={() => {
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- clears this tab's memory
                window.location.assign("/sign-in");
              }}
            >
              Sign in
            </Button>
          </div>
        </section>
      </article>
    </main>
  );
}
