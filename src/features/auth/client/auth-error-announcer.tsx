"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast-stack";

type ErrorCopy = { title: string; detail: string };

const OAUTH_COPY: ErrorCopy = {
  title: "Sign-in didn't complete",
  detail: "Google sign-in didn't finish. Please try again.",
};

/**
 * Failure copy for the `?error=` codes the auth pages can receive, keyed by
 * normalized code. Unknown values read as a failed OAuth round trip and the
 * query value itself is never rendered (it arrives from a URL anyone can type).
 */
const ERROR_COPY: Record<string, ErrorCopy> = {
  OAUTH: OAUTH_COPY,
  UNAVAILABLE: {
    title: "Sign-in unavailable",
    detail: "Sign-in is temporarily unavailable. Please retry shortly.",
  },
  SESSION: {
    title: "Session ended",
    detail: "Your session ended. Sign in again to continue.",
  },
  TWO_FACTOR_REQUIRED: {
    title: "Two-factor sign-in required",
    detail:
      "This account uses two-factor sign-in. Sign in with your email and password, then enter your authenticator code.",
  },
};

function copyForErrorCode(errorCode: string): ErrorCopy {
  return ERROR_COPY[errorCode.trim().toUpperCase()] ?? OAUTH_COPY;
}

/**
 * The auth pages' error announcer — the same contract as the landing's:
 * the proxy, `/auth/complete` and the session guard redirect here with a
 * code, and this is the one place that turns a code into words. Unknown
 * codes read as a failed OAuth round trip; the value itself never renders
 * ("the query arrives from a URL anyone can type"). Announces once, then
 * strips the error query params via history.replaceState.
 */
export function AuthErrorAnnouncer({ errorCode }: { errorCode?: string }) {
  const announced = useRef(false);
  const [inlineCopy, setInlineCopy] = useState<ErrorCopy | null>(null);

  useEffect(() => {
    if (announced.current || !errorCode) return;
    announced.current = true;
    const copy = copyForErrorCode(errorCode);
    setInlineCopy(copy);
    toast.error(copy.title, { description: copy.detail });
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, [errorCode]);

  // The toast announces once; this safe allowlisted copy remains available after it times out.
  return inlineCopy ? (
    <div role="note" aria-label="Sign-in error" className="mb-grouped">
      <p className="oz-error-inline text-sm font-medium">{inlineCopy.title}</p>
      <p className="mt-attached text-sm text-muted-foreground">{inlineCopy.detail}</p>
    </div>
  ) : null;
}
