import type { z } from "zod";

/**
 * The MCP tool contract.
 *
 * Kept free of `server-only` and of any domain import so the shape a tool must
 * satisfy is visible in one small file — and so the confirmation gate can be
 * reasoned about without loading Prisma.
 */

export type McpToolScope = "read" | "write";

/** What a tool is allowed to know about its caller. */
export type ToolContext = {
  /** The verified owner. Always from the token row, never from tool input. */
  userId: string;
  tokenId: string;
  /** The token's own scope: a `read` token is refused on every write tool. */
  tokenScope: McpToolScope;
  /** HMAC material for the confirmation round trip (see confirm-core.ts). */
  confirmKey: Buffer;
};

/**
 * What the first half of a write returns: no change happened, and here is the
 * exact payload the second call must confirm.
 */
export type ConfirmationPrompt = {
  status: "confirmation_required";
  tool: string;
  /** One sentence describing the change. */
  summary: string;
  payloadHash: string;
  /**
   * The exact phrase the second call must carry. Stated in the payload, not only
   * in the prose `instruction`, so a client that renders structured data alone
   * can still show the person what to type.
   */
  confirmPhrase: string;
  confirmationToken: string;
  /** ISO timestamp; the token stops verifying after this. */
  expiresAt: string;
  instruction: string;
};

export type ToolResult =
  | { kind: "data"; value: unknown }
  | { kind: "confirmation"; prompt: ConfirmationPrompt }
  | { kind: "error"; code: string; message: string; details?: unknown };

/**
 * A tool definition. `handle` throws domain errors (`RequestError`,
 * `StorageError`, zod) — the server wrapper normalises them, so no handler has
 * to invent an error shape.
 */
export type ToolDefinition<
  S extends z.ZodObject<z.ZodRawShape> = z.ZodObject<z.ZodRawShape>,
> = {
  name: string;
  title: string;
  description: string;
  scope: McpToolScope;
  schema: S;
  /**
   * Human summary for the confirmation prompt; falls back to the payload.
   * Declared in method syntax on purpose: method parameters are checked
   * bivariantly, so a concrete definition stays assignable to the erased
   * `AnyToolDefinition` without a cast at every registration site.
   */
  summarize?(input: z.infer<S>): string;
  handle(ctx: ToolContext, input: z.infer<S>): Promise<unknown>;
};

/** Any tool, erased for storage in one array. */
export type AnyToolDefinition = {
  name: string;
  title: string;
  description: string;
  scope: McpToolScope;
  /**
   * Only the raw shape is needed to register the tool, and every zod object
   * has one. Typing the erasure this way (instead of `ZodObject<ZodRawShape>`)
   * keeps concrete definitions assignable without a cast — zod's object types
   * are not cleanly covariant in their shape parameter.
   */
  schema: { shape: z.ZodRawShape };
  summarize?(input: never): string;
  handle(ctx: ToolContext, input: never): Promise<unknown>;
};
