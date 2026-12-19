import "server-only";
import { audit } from "@/platform/audit";
import { McpAuthError, requireWriteScope } from "@/features/mcp/auth";
import { gateWrite } from "@/features/mcp/gate";
import { stripConfirmation, type ConfirmationArgs } from "@/features/mcp/input";
import { fail, toToolError } from "@/features/mcp/result";
import type { AnyToolDefinition, ToolContext, ToolResult } from "@/features/mcp/contracts";

/**
 * One tool call, end to end: scope check → confirmation gate → handler →
 * normalised result.
 *
 * Every path returns a `ToolResult`; nothing here throws past the boundary. That
 * matters for MCP: a thrown error would end the JSON-RPC response, whereas a
 * tool result lets the model read what went wrong and try a different call.
 * Request-level failures (a bad token) are the exception and are handled by the
 * route before this runs.
 *
 * Each call writes one audit line — tool, token, phase, outcome. Never the
 * arguments: a payload can contain notes and file names.
 */

function defaultSummary(payload: Record<string, unknown>): string {
  return `Change the workspace with exactly this payload:\n${JSON.stringify(payload, null, 2)}`;
}

export async function runTool(
  ctx: ToolContext,
  def: AnyToolDefinition,
  input: Record<string, unknown>,
): Promise<ToolResult> {
  const meta = { token: ctx.tokenId, tool: def.name, scope: def.scope };
  try {
    if (def.scope === "write") {
      // Layer one: a read-only token cannot even see a confirmation prompt for
      // a write, so it can never be talked into one.
      requireWriteScope(ctx);

      const gate = gateWrite({
        ctx,
        tool: def.name,
        summary: (payload) =>
          def.summarize ? def.summarize(payload as never) : defaultSummary(payload),
        input: input as ConfirmationArgs & Record<string, unknown>,
      });
      if (gate) {
        audit(`mcp.${def.name}`, ctx.userId, {
          outcome: "ok",
          meta: { ...meta, phase: "confirmation" },
        });
        return gate;
      }
    }

    // The confirmation fields are transport furniture, not tool input.
    const args =
      def.scope === "write"
        ? stripConfirmation(input as ConfirmationArgs & Record<string, unknown>)
        : input;
    const value = await def.handle(ctx, args as never);
    audit(`mcp.${def.name}`, ctx.userId, {
      outcome: "ok",
      meta: { ...meta, phase: "done" },
    });
    return { kind: "data", value };
  } catch (error) {
    if (error instanceof McpAuthError) {
      audit(`mcp.${def.name}`, ctx.userId, {
        outcome: "denied",
        meta: { ...meta, phase: "denied", code: error.code },
      });
      return fail(error.code, error.message);
    }
    const result = toToolError(error);
    audit(`mcp.${def.name}`, ctx.userId, {
      outcome: "error",
      meta: {
        ...meta,
        phase: "error",
        ...(result.kind === "error" ? { code: result.code } : {}),
      },
    });
    return result;
  }
}
