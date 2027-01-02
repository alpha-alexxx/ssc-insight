"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type AuthAttemptKind =
  | "password"
  | "google"
  | "passkey"
  | "email-code-request"
  | "email-code-verify"
  | "email-code-resend"
  | "totp"
  | "backup-code"
  | "reset-request"
  | "reset-resend"
  | "reset-password";

export interface AuthAttemptToken {
  id: number;
  kind: AuthAttemptKind;
}

export interface AuthAttemptController {
  pending: boolean;
  begin: (kind: AuthAttemptKind) => AuthAttemptToken | null;
  finish: (token: AuthAttemptToken) => void;
  isCurrent: (token: AuthAttemptToken) => boolean;
}

/** One explicit attempt at a time; late results never own a newer step. */
export function useAuthAttempt(): AuthAttemptController {
  const current = useRef<AuthAttemptToken | null>(null);
  const sequence = useRef(0);
  const mounted = useRef(true);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      current.current = null;
    };
  }, []);

  const begin = useCallback((kind: AuthAttemptKind) => {
    if (current.current || !mounted.current) return null;
    sequence.current += 1;
    const token = { id: sequence.current, kind };
    current.current = token;
    setPending(true);
    return token;
  }, []);

  const finish = useCallback((token: AuthAttemptToken) => {
    if (current.current?.id !== token.id) return;
    current.current = null;
    if (mounted.current) setPending(false);
  }, []);

  const isCurrent = useCallback(
    (token: AuthAttemptToken) => mounted.current && current.current?.id === token.id,
    [],
  );

  return { pending, begin, finish, isCurrent };
}
