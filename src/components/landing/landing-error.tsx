"use client";
import { useEffect, useRef } from "react";
import { toast } from "@/components/ui/toast-stack";

type ErrorCopy = { title: string; detail: string };

const OAUTH_COPY: ErrorCopy = {
  title: "Sign-in didn't complete",
  detail: "Google sign-in didn't finish. Please try again.",
};

/**
 * Failure copy for the `?error=` codes the landing can receive. Codes are
 * matched case-insensitively; unknown values (including better-auth's own
 * provider codes such as `access_denied` and `invalid_code`) fall back to
 * the OAuth copy. The query value itself is never rendered, since it arrives
 * from a URL anyone can type.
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
 * Announces a failed OAuth/session round trip exactly once, then drops the
 * query so a reload (or a shared link) does not re-toast.
 *
 * This contract is the reason `/` can stay the only sign-in surface: the
 * proxy, `/auth/complete` and the session guard all redirect here with a
 * code, and this is the one place that turns a code into words.
 */
export function LandingError({ errorCode }: { errorCode?: string }) {
  const announced = useRef(false);

  useEffect(() => {
    if (announced.current || !errorCode) return;
    announced.current = true;
    const copy = copyForErrorCode(errorCode);
    toast.error(copy.title, { description: copy.detail });
    const url = new URL(window.location.href);
    url.searchParams.delete("error");
    url.searchParams.delete("error_description");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, [errorCode]);

  return null;
}
