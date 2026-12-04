import { ZodError } from "zod";
import { RequestError } from "@/lib/api";
import { StorageError } from "@/lib/storage/errors";
import type { ToolResult } from "./types";

/**
 * Tool results and error mapping.
 *
 * A tool result is prose for the model plus structured data for a programmatic
 * client — both, not either. Errors are deliberately shaped like the rest of
 * the app: a stable code and a sentence a person can act on. Stack traces,
 * driver strings and SQL never leave this function.
 */

export function ok(value: unknown): ToolResult {
  return { kind: "data", value };
}

export function fail(
  code: string,
  message: string,
  details?: unknown,
): ToolResult {
  return details === undefined
    ? { kind: "error", code, message }
    : { kind: "error", code, message, details };
}

/**
 * Normalise anything a handler threw.
 *
 * The mapping mirrors `apiError()` on purpose: the same failure should read the
 * same whether it arrived through the browser API or a bot. Prisma's P2025
 * ("record not found") becomes the same 404 sentence the repository already
 * uses for a foreign id, so ownership stays indistinguishable from absence.
 */
export function toToolError(error: unknown): ToolResult {
  if (error instanceof ZodError) {
    const issues = error.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    return fail(
      "VALIDATION_ERROR",
      issues.map((issue) => `${issue.path || "input"}: ${issue.message}`).join("; ") ||
        "The input does not match the tool's schema.",
      { issues },
    );
  }
  if (error instanceof StorageError)
    return fail(error.code, error.message);
  if (error instanceof RequestError)
    return fail(error.status === 404 ? "NOT_FOUND" : "REQUEST_ERROR", error.message);

  const code =
    error && typeof error === "object" && "code" in error
      ? (error as { code?: unknown }).code
      : null;
  if (code === "P2025" || code === "P2016")
    return fail("NOT_FOUND", "That record does not exist in your workspace.");
  if (code === "P2002" || code === "P2003")
    return fail(
      "CONFLICT",
      "This change conflicts with an existing record. Re-read it and retry.",
    );
  if (code === "P2034")
    return fail(
      "CONFLICT",
      "Data changed while this was being written. Re-read it and retry.",
    );

  // Anything else is an internal failure. Say so honestly; do not guess.
  return fail(
    "TOOL_FAILED",
    "The workspace could not complete this request. Nothing was changed if the error was raised before the write.",
  );
}
