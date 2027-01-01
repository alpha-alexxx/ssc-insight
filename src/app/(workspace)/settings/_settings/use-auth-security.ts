"use client";

import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authClient } from "@/features/auth/client";
import {
  authFailureCopy,
  changePassword,
  EmailAuthError,
  listSessions,
  revokeOtherSessions,
  twoFactorDisable,
  twoFactorEnable,
  twoFactorRegenerateBackupCodes,
  twoFactorVerifyTotp,
  type TwoFactorEnrollment,
} from "@/features/auth/email-client";
import {
  addPasskey,
  deletePasskey,
  isPasskeyCeremonyAborted,
  listPasskeys,
  PasskeyRequestError,
  renamePasskey,
  type PasskeyRow,
} from "@/features/auth/passkey";
import { toast } from "@/components/ui/toast-stack";

/**
 * The Sign-in & security panel's data and actions.
 *
 * Identity comes from the Better Auth session hook; sessions, passkeys and
 * every two-factor / password action ride the wire client. The whole surface
 * degrades honestly: `twoFactorEnabled` is feature-detected off the session
 * (absent when the server has no two-factor plugin), and wire failures
 * surface as inline errors via the returned action results, never thrown
 * UI-side.
 */

export type SecurityUser = {
  name: string | null;
  email: string | null;
  emailVerified: boolean | null;
  image: string | null;
  twoFactorEnabled: boolean | null;
};

function readSecurityUser(data: unknown): SecurityUser | null {
  const user = (data as { user?: Record<string, unknown> } | null)?.user;
  if (!user || typeof user !== "object") return null;
  return {
    name: typeof user.name === "string" ? user.name : null,
    email: typeof user.email === "string" ? user.email : null,
    emailVerified: typeof user.emailVerified === "boolean" ? user.emailVerified : null,
    image: typeof user.image === "string" ? user.image : null,
    // Feature detection: the field only exists when the server runs the
    // two-factor plugin. Null means "cannot know", which the panel copy
    // renders as unavailable rather than a fake Off.
    twoFactorEnabled: typeof user.twoFactorEnabled === "boolean" ? user.twoFactorEnabled : null,
  };
}

export type SecurityActionResult = {
  ok: boolean;
  failure?: string;
  /** True when a passkey ceremony was dismissed; callers stay quiet. */
  cancelled?: boolean;
};

export function useAuthSecurity() {
  const queryClient = useQueryClient();
  const sessionQuery = authClient.useSession();
  const user = readSecurityUser(sessionQuery.data);
  const sessionId =
    (sessionQuery.data as { session?: { id?: string } } | null)?.session?.id ?? null;

  // Sessions live in the query cache like every other server read: the
  // panel renders the loading/error states off the query, and "Retry" is a
  // plain refetch. `retry: false` — a missing list is a degradation, not a
  // reason to hammer the auth handler.
  const sessionsQuery = useQuery({
    queryKey: ["auth", "sessions"],
    queryFn: () => listSessions(),
    staleTime: 30_000,
    retry: false,
  });
  const sessions = sessionsQuery.isSuccess ? sessionsQuery.data : null;
  const sessionsBusy = sessionsQuery.isFetching;
  const refreshSessions = useCallback(() => sessionsQuery.refetch(), [sessionsQuery]);

  // Registered passkeys use the same cache pattern.
  const passkeysQuery = useQuery({
    queryKey: ["auth", "passkeys"],
    queryFn: () => listPasskeys(),
    staleTime: 30_000,
    retry: false,
  });
  const passkeys: PasskeyRow[] | null = passkeysQuery.isSuccess ? passkeysQuery.data : null;
  const passkeysBusy = passkeysQuery.isFetching;
  const refreshPasskeys = useCallback(() => passkeysQuery.refetch(), [passkeysQuery]);

  const run = useCallback(
    async (
      action: () => Promise<void>,
      successMessage: string,
      successDetail?: string,
    ): Promise<SecurityActionResult> => {
      try {
        await action();
        toast.success(successMessage, {
          description: successDetail,
        });
        // Session-affecting actions may change what the account exposes.
        await queryClient.invalidateQueries({ queryKey: ["auth"] });
        await refreshSessions();
        return { ok: true };
      } catch (e) {
        if (e instanceof PasskeyRequestError) {
          const cancelled = isPasskeyCeremonyAborted(e.code);
          return { ok: false, failure: cancelled ? undefined : e.message, cancelled };
        }
        return {
          ok: false,
          failure:
            e instanceof EmailAuthError
              ? authFailureCopy(e.reason, e.retryAfterSeconds)
              : "The sign-in service is unreachable right now.",
        };
      }
    },
    [queryClient, refreshSessions],
  );

  const actions = {
    changePassword: (input: {
      currentPassword: string;
      newPassword: string;
      revokeOtherSessions: boolean;
    }) =>
      run(
        () =>
          changePassword({
            currentPassword: input.currentPassword,
            newPassword: input.newPassword,
            revokeOtherSessions: input.revokeOtherSessions,
          }),
        "Password updated",
      ),
    enrollTwoFactor: (password: string): Promise<TwoFactorEnrollment> => twoFactorEnable(password),
    verifyEnrollment: (code: string) =>
      run(() => twoFactorVerifyTotp(code), "Two-factor is on", "Keep the backup codes safe."),
    disableTwoFactor: (password: string) =>
      run(() => twoFactorDisable(password), "Two-factor is off"),
    regenerateBackupCodes: (password: string) => twoFactorRegenerateBackupCodes(password),
    revokeOthers: () => run(() => revokeOtherSessions(), "Other sessions signed out"),
    addPasskey: (name: string) =>
      run(() => addPasskey(name), "Passkey added", "You can now sign in with it."),
    renamePasskey: (id: string, name: string) =>
      run(() => renamePasskey(id, name), "Passkey renamed"),
    deletePasskey: (id: string) => run(() => deletePasskey(id), "Passkey removed"),
  };

  return {
    user,
    sessionId,
    sessions,
    sessionsBusy,
    refreshSessions,
    passkeys,
    passkeysBusy,
    refreshPasskeys,
    actions,
  };
}
