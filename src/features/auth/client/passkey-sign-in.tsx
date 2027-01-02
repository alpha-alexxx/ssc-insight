"use client";

import { useEffect, useRef, useState } from "react";
import { authClient } from "@/features/auth/client";
import {
  isPasskeyCeremonyAborted,
  passkeyFailureCopy,
  useBrowserSupportsPasskeys,
} from "@/features/auth/passkey";
import { EmailAuthError, authFailureCopy } from "@/features/auth/email-client";
import type { AuthAttemptController } from "@/features/auth/client/auth-attempt";
import { withAuthTimeout } from "@/features/auth/client/with-auth-timeout";
import { AuthFieldError } from "@/features/auth/client/auth-field-error";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";

/**
 * Passkey sign-in for the credentials form.
 *
 * Two independent paths share the same success handoff (`onDone(email)`):
 *
 * - **Conditional UI** (`useConditionalPasskeySignIn`): when the browser
 *   supports WebAuthn conditional mediation, the email field advertises
 *   `autocomplete="username webauthn"` and one silent `signIn.passkey({ autoFill: true })`
 *   request waits for the browser's own passkey suggestion. Success hands
 *   off to the success panel; a dismissed or unavailable ceremony stays
 *   invisible — no inline error ever appears from this path.
 * - **Explicit button** (`PasskeySignInButton`): rendered only when the
 *   browser exposes WebAuthn; runs a timed ceremony so a hung prompt can't
 *   freeze the card. A user dismissal is silent, other failures show one
 *   honest line under the button.
 *
 * Neither path is gated on a build flag — availability is a property of the
 * browser and of the server's passkey configuration.
 */

/** True when WebAuthn conditional mediation (autofill) can be used. */
async function conditionalMediationAvailable(): Promise<boolean> {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const PKC = (
    window as {
      PublicKeyCredential?: {
        isConditionalMediationAvailable?: () => Promise<boolean>;
      };
    }
  ).PublicKeyCredential;
  if (!PKC || typeof PKC.isConditionalMediationAvailable !== "function") return false;
  if (!navigator.credentials) return false;
  try {
    return await PKC.isConditionalMediationAvailable();
  } catch {
    return false;
  }
}

/**
 * Start the conditional passkey request once, returning whether the email
 * field should advertise `username webauthn`. Runs only while the credentials
 * step is mounted; never wraps the long-lived request in the auth timeout
 * (conditional requests stay pending until a suggestion is chosen).
 */
export function useConditionalPasskeySignIn(onDone: (email: string) => void): boolean {
  const [ready, setReady] = useState(false);
  const startedRef = useRef(false);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    let cancelled = false;
    if (startedRef.current) return;
    async function start() {
      if (!(await conditionalMediationAvailable())) return;
      if (cancelled || startedRef.current) return;
      startedRef.current = true;
      setReady(true);
      try {
        const result = await authClient.signIn.passkey({ autoFill: true });
        if (cancelled) return;
        const email = result.data?.user?.email;
        if (email) onDoneRef.current(email);
      } catch {
        // Conditional requests fail silently by design: the reader never
        // asked for a prompt, so a missing or dismissed passkey is not an error.
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, []);

  return ready;
}

/** The passkey error code from a Better Auth result, when it carries one. */
function wireErrorCode(error: { code?: string } | { message?: string; status?: number } | null) {
  return error && "code" in error && typeof error.code === "string" ? error.code : null;
}

/** Explicit "Sign in with a passkey" button for the credentials form. */
export function PasskeySignInButton({
  onDone,
  className,
  attempt,
}: {
  onDone: (email: string) => void;
  className?: string;
  attempt: AuthAttemptController;
}) {
  const supported = useBrowserSupportsPasskeys();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (!supported) return null;

  async function signIn() {
    const token = attempt.begin("passkey");
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const result = await withAuthTimeout(authClient.signIn.passkey());
      if (!attempt.isCurrent(token)) return;
      if (result.data?.user?.email) {
        onDone(result.data.user.email);
        return;
      }
      const code = wireErrorCode(result.error);
      if (isPasskeyCeremonyAborted(code)) return;
      setError(code ? passkeyFailureCopy(code) : authFailureCopy("unavailable"));
    } catch (caught) {
      if (!attempt.isCurrent(token)) return;
      if (caught instanceof EmailAuthError) {
        setError(authFailureCopy(caught.reason, caught.retryAfterSeconds));
      } else {
        const code = caught instanceof Error ? caught.name : null;
        if (isPasskeyCeremonyAborted(code)) return;
        setError(passkeyFailureCopy(null));
      }
    } finally {
      setBusy(false);
      attempt.finish(token);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        variant="outline"
        size="lg"
        disabled={busy || attempt.pending}
        loading={busy}
        statusLabels={{ pending: "Waiting for passkey…" }}
        onClick={() => void signIn()}
        icon={<PlainIcon name="fingerprint" />}
        className={className}
      >
        Sign in with a passkey
      </Button>
      <AuthFieldError>{error}</AuthFieldError>
    </div>
  );
}
