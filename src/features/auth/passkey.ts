"use client";

/**
 * Passkey helpers shared by the sign-in surface and the settings card.
 *
 * The Better Auth passkey plugin talks WebAuthn through `@simplewebauthn/browser`;
 * its errors arrive either as an HTTP error code from the server or as a
 * WebAuthn ceremony code from the browser. A cancelled ceremony
 * (`ERROR_CEREMONY_ABORTED`, `AUTH_CANCELLED`) is a dismissal, not a failure —
 * the UI stays quiet and lets the reader try again. Everything else maps to
 * an honest one-line message instead of the plugin's raw English.
 */

import { useSyncExternalStore } from "react";
import { authClient } from "@/features/auth/client";
import { authFailureCopy } from "@/features/auth/email-client";

/**
 * Best-effort authenticator names for common AAGUIDs (mirrors Better Auth's
 * own list). Kept client-side because the package's root entry also pulls the
 * server plugin; privacy-preserving platforms report an all-zero AAGUID.
 */
const AUTHENTICATOR_NAMES: Record<string, string> = {
  "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4": "Google Password Manager",
  "fbfc3007-154e-4ecc-8c0b-6e020557d7bd": "Apple Passwords",
  "dd4ec289-e01d-41c9-bb89-70fa845d4bf2": "iCloud Keychain (Managed)",
  "08987058-cadc-4b81-b6e1-30de50dcbe96": "Windows Hello",
  "9ddd1817-af5a-4672-a2b9-3e3dd95000a9": "Windows Hello",
  "6028b017-b1d4-4c02-b4b3-afcdafc96bb2": "Windows Hello",
  "bada5566-a7aa-401f-bd96-45619a55120d": "1Password",
  "d548826e-79b4-db40-a3d8-11116f7e8349": "Bitwarden",
  "531126d6-e717-415c-9320-3d9aa6981239": "Dashlane",
  "b78a0a55-6ef8-d246-a042-ba0f6d55050c": "LastPass",
  "b84e4048-15dc-4dd0-8640-f4f60813c8af": "NordPass",
  "50726f74-6f6e-5061-7373-50726f746f6e": "Proton Pass",
  "0ea242b4-43c4-4a1b-8b17-dd6d0b6baec6": "Keeper",
  "53414d53-554e-4700-0000-000000000000": "Samsung Pass",
};
const ANONYMOUS_AAGUID = "00000000-0000-0000-0000-000000000000";

/** Resolve a best-effort provider label for an authenticator AAGUID. */
export function authenticatorName(aaguid: string | null | undefined): string | null {
  const normalized = aaguid?.trim().toLowerCase();
  if (!normalized || normalized === ANONYMOUS_AAGUID) return null;
  return AUTHENTICATOR_NAMES[normalized] ?? null;
}

/** The label a passkey row shows: its name, else its authenticator, else generic. */
export function passkeyDisplayName(passkey: {
  name: string | null;
  aaguid: string | null;
}): string {
  return passkey.name || authenticatorName(passkey.aaguid) || "Passkey";
}

/** One registered passkey, normalized for display in the settings card. */
export type PasskeyRow = {
  id: string;
  name: string | null;
  aaguid: string | null;
  deviceType: string | null;
  backedUp: boolean;
  createdAt: string | null;
};

/** True when the reader dismissed the passkey prompt — never show an error. */
export function isPasskeyCeremonyAborted(code: string | null | undefined): boolean {
  if (!code) return false;
  return (
    code === "ERROR_CEREMONY_ABORTED" ||
    code === "ERROR_USER_CANCELLED" ||
    code === "AUTH_CANCELLED" ||
    code === "REGISTRATION_CANCELLED" ||
    code === "NotAllowedError"
  );
}

/** Map a passkey error code to one honest line of copy. */
export function passkeyFailureCopy(code: string | null | undefined): string {
  switch (code) {
    case "PREVIOUSLY_REGISTERED":
      return "That passkey is already registered on this account.";
    case "AUTHENTICATION_FAILED":
    case "FAILED_TO_VERIFY_REGISTRATION":
      return "That passkey couldn't be verified. Try again.";
    case "FAILED_TO_UPDATE_PASSKEY":
      return "The passkey couldn't be updated. Try again.";
    case "PASSKEY_NOT_FOUND":
      return "That passkey is no longer registered on this account.";
    case "YOU_ARE_NOT_ALLOWED_TO_REGISTER_THIS_PASSKEY":
      return "This account can't register that passkey here.";
    case "ORIGIN_NOT_CONFIGURED":
      return "Passkeys aren't configured for this domain yet.";
    case "CHALLENGE_NOT_FOUND":
      return "The passkey request expired. Close this and try again.";
    case "SESSION_REQUIRED":
      return "Sign in again before managing passkeys.";
    case "TWO_FACTOR_REQUIRED":
      return authFailureCopy("two-factor-required");
    default:
      return "The passkey request couldn't complete. Please retry shortly.";
  }
}

/** True when this browser can create and use passkeys. */
export function browserSupportsPasskeys(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const PKC = (window as { PublicKeyCredential?: unknown }).PublicKeyCredential;
  return typeof PKC === "function" && !!navigator.credentials;
}

const subscribeToPasskeySupport = () => () => {};
const returnFalse = () => false;
const returnTrue = () => true;

/**
 * React binding for {@link browserSupportsPasskeys}. Reads the browser
 * capability through `useSyncExternalStore` so the server snapshot can be
 * chosen per surface (a button stays hidden until support is confirmed; a
 * card waits for the client before claiming the browser can't do passkeys).
 */
export function useBrowserSupportsPasskeys(serverSnapshot = false): boolean {
  return useSyncExternalStore(
    subscribeToPasskeySupport,
    browserSupportsPasskeys,
    serverSnapshot ? returnTrue : returnFalse,
  );
}

/** A failed passkey request, carrying the raw code so callers can stay quiet on abort. */
export class PasskeyRequestError extends Error {
  code: string | null;

  constructor(code: string | null, message: string) {
    super(message);
    this.name = "PasskeyRequestError";
    this.code = code;
  }
}

type PasskeyWireError = { status?: number; code?: string; message?: string } | null;

type PasskeyResult<T> = { data: T | null; error: PasskeyWireError };

async function callPasskey<T>(task: () => Promise<PasskeyResult<T>>): Promise<T> {
  let result: PasskeyResult<T>;
  try {
    result = await task();
  } catch {
    throw new PasskeyRequestError(
      null,
      "The passkey request couldn't reach the server. Check your connection and retry.",
    );
  }
  if (result.error) {
    const code = result.error.code ?? null;
    throw new PasskeyRequestError(code, passkeyFailureCopy(code));
  }
  return result.data as T;
}

/** Normalize the server's passkey list (older rows may omit optional fields). */
export function normalizePasskeys(data: unknown): PasskeyRow[] {
  if (!Array.isArray(data)) return [];
  return data
    .filter((row): row is Record<string, unknown> => typeof row === "object" && row != null)
    .map((row) => ({
      id: String(row.id ?? ""),
      name: typeof row.name === "string" && row.name.trim() ? row.name : null,
      aaguid: typeof row.aaguid === "string" && row.aaguid ? row.aaguid : null,
      deviceType: typeof row.deviceType === "string" ? row.deviceType : null,
      backedUp: row.backedUp === true,
      createdAt:
        typeof row.createdAt === "string"
          ? row.createdAt
          : row.createdAt instanceof Date && !Number.isNaN(row.createdAt.getTime())
            ? row.createdAt.toISOString()
            : null,
    }))
    .filter((row) => row.id);
}

/** The account's registered passkeys. */
export async function listPasskeys(): Promise<PasskeyRow[]> {
  const data = await callPasskey<unknown>(() => authClient.passkey.listUserPasskeys());
  return normalizePasskeys(data);
}

/** Register a new passkey for the signed-in account. */
export async function addPasskey(name: string): Promise<void> {
  await callPasskey<unknown>(() => authClient.passkey.addPasskey({ name }));
}

/** Rename an existing passkey. */
export async function renamePasskey(id: string, name: string): Promise<void> {
  await callPasskey<unknown>(() => authClient.passkey.updatePasskey({ id, name }));
}

/** Remove a passkey from the account. */
export async function deletePasskey(id: string): Promise<void> {
  await callPasskey<unknown>(() => authClient.passkey.deletePasskey({ id }));
}
