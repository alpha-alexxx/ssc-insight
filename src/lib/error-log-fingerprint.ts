/**
 * Error-signature normalization — the pure half of error capture.
 *
 * Kept in its own module (and free of Prisma and `server-only`) so the
 * fingerprint can be unit-tested directly. It is imported only by server code
 * (`error-capture.ts`); a client component must never import it, because it
 * uses node:crypto.
 *
 * The fingerprint is what turns a firehose of identical failures into one
 * grouped row with an occurrence count: the variable parts of a message — uuids,
 * timestamps, IPs, long numbers — are masked before hashing.
 */

import { createHash } from "node:crypto";

/** Mask the parts of a message that differ between two occurrences of the same
 * fault, so they collapse onto one fingerprint. */
export function normalizeErrorMessage(message: string): string {
  return message
    .replace(
      /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi,
      "<uuid>",
    )
    .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?/g, "<timestamp>")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "<ip>")
    .replace(/\d{10,}/g, "<number>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 500);
}

/** Stable 64-char signature for one fault on one surface. */
export function errorFingerprint(parts: {
  type: string;
  code?: string | null;
  message: string;
  path?: string | null;
}): string {
  return createHash("sha256")
    .update(
      [
        parts.type,
        parts.code ?? "",
        normalizeErrorMessage(parts.message),
        parts.path ?? "",
      ].join("\u0000"),
    )
    .digest("hex");
}

/** Severity for an error we are capturing. An explicit severity wins; a
 * request-level 4xx code reads as a warning; a client failure is fatal. */
export function severityForError(
  type: "server" | "client" | "api",
  code: string | undefined,
  explicit?: "error" | "warning" | "fatal",
): "error" | "warning" | "fatal" {
  if (explicit) return explicit;
  if (
    code === "VALIDATION_ERROR" ||
    code === "NOT_FOUND" ||
    code === "CONFLICT" ||
    code === "REQUEST_ERROR"
  )
    return "warning";
  return type === "client" ? "fatal" : "error";
}