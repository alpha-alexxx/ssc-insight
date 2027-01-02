"use client";

import { useState } from "react";
import { startGoogleSignIn } from "@/features/auth/sign-in";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { GoogleGlyph } from "@/features/auth/client/google-glyph";
import type { AuthAttemptController } from "@/features/auth/client/auth-attempt";

export interface GoogleSignInButtonProps {
  label: string;
  compactLabel?: string;
  ariaLabel?: string;
  variant?: "default" | "outline";
  size?: "sm" | "default";
  className?: string;
  disabled?: boolean;
  attempt?: AuthAttemptController;
  onError?: (message: string) => void;
}

/** Google is attempted against the live provider; no build flag pretends it is configured. */
export function GoogleSignInButton({
  label,
  compactLabel,
  ariaLabel,
  variant = "default",
  size = "default",
  className,
  disabled = false,
  attempt,
  onError,
}: GoogleSignInButtonProps) {
  const [busy, setBusy] = useState(false);
  const hairlineVariant: ButtonVariant = variant === "outline" ? "outline" : "secondary";
  const hairlineSize: ButtonSize = size === "sm" ? "sm" : "lg";

  async function signIn() {
    const token = attempt?.begin("google") ?? null;
    if (attempt && !token) return;
    setBusy(true);
    onError?.("");
    const message =
      "Google did not start sign-in. It might be unavailable on this deployment. Please retry, or try another method.";
    try {
      await startGoogleSignIn();
      if (token && attempt && !attempt.isCurrent(token)) return;
    } catch {
      if (!token || attempt?.isCurrent(token)) {
        onError?.(message);
      }
    } finally {
      setBusy(false);
      if (token && attempt) attempt.finish(token);
    }
  }

  return (
    <Button
      variant={hairlineVariant}
      size={hairlineSize}
      type="button"
      disabled={disabled || busy}
      loading={busy}
      aria-busy={busy || undefined}
      aria-label={ariaLabel ?? label}
      onClick={() => void signIn()}
      icon={<GoogleGlyph />}
      statusLabels={{ pending: "Connecting…" }}
      className={className}
    >
      {compactLabel ? (
        <>
          <span className="hidden sm:inline">{label}</span>
          <span className="sm:hidden">{compactLabel}</span>
        </>
      ) : (
        label
      )}
    </Button>
  );
}
