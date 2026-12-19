import "server-only";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { CONFIRM_PHRASE } from "@/features/mcp/phrase";
import { MCP_TOOLS } from "@/features/mcp/registry";
import { runTool } from "@/features/mcp/run";
import type { ToolContext, ToolResult } from "@/features/mcp/contracts";

/**
 * The MCP server factory.
 *
 * One instance per HTTP request, thrown away afterwards. That is not a
 * limitation — it is the only correct shape on a serverless deployment: nothing
 * survives between invocations, so session state would have to be external, and
 * a stateless server has no cross-request state to leak between an
 * authenticated caller and the next one.
 *
 * `instructions` is the one place the model is told about the confirmation
 * round trip before it calls anything. Clients surface it; a model that reads it
 * asks the user instead of guessing.
 */

export const MCP_SERVER_INFO = {
  name: "ssc-insight",
  version: "1.0.0",
} as const;

const INSTRUCTIONS = [
  "This server reads and updates a private SSC CGL preparation tracker.",
  "Reads are safe and complete: analytics, saved mocks, the built-in study plan, personal tasks, custom schedules, targets, the exam catalog and cloud files.",
  "Writes are limited to logging a mock, personal tasks, plan progress, schedule rows and targets. There is no delete, no trash purge and no backup replace.",
  `Every write needs two calls. The first returns status 'confirmation_required' with a summary, the phrase to confirm and a confirmationToken and changes nothing. Show that summary to the user verbatim; only if they approve, repeat the call with the identical arguments plus confirm: "${CONFIRM_PHRASE}" and the confirmationToken. The phrase is case-sensitive. Never invent it on the user's behalf.`,
  "A read-only token cannot write at all. Everything is scoped to the token's owner: never ask for or supply a user id.",
].join(" ");

/** Above this, prose becomes a token sink; the structured payload still carries it. */
const TEXT_LIMIT = 60_000;

function asText(value: unknown): string {
  if (typeof value === "string") return value;
  const json = JSON.stringify(value, null, 2);
  return json === undefined ? String(value) : json;
}

function clip(text: string): string {
  if (text.length <= TEXT_LIMIT) return text;
  return `${text.slice(0, TEXT_LIMIT)}\n\n[truncated: the structured result carries the complete value]`;
}

function jsonBlock(value: unknown): string {
  const json = JSON.stringify(value, null, 2);
  return ["```json", json ?? "null", "```"].join("\n");
}

/** Structured content must be an object; an array or scalar is wrapped. */
function asStructured(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value))
    return value as Record<string, unknown>;
  return { value };
}

function render(result: ToolResult): CallToolResult {
  switch (result.kind) {
    case "data":
      return {
        content: [{ type: "text", text: clip(asText(result.value)) }],
        structuredContent: asStructured(result.value),
      };
    case "confirmation":
      return {
        // Not an error: this is the expected first half of an approved write.
        content: [
          {
            type: "text",
            text: [
              "Confirmation required — nothing was changed.",
              "",
              result.prompt.summary,
              "",
              result.prompt.instruction,
              `Expires: ${result.prompt.expiresAt}`,
              "",
              "Confirmation data (JSON):",
              jsonBlock(result.prompt),
            ].join("\n"),
          },
        ],
        structuredContent: { ...result.prompt },
      };
    case "error": {
      const structuredContent = {
        code: result.code,
        message: result.message,
        ...(result.details === undefined ? {} : { details: result.details }),
      };
      return {
        isError: true,
        content: [
          {
            type: "text",
            text: [result.message, "", "Error details (JSON):", jsonBlock(structuredContent)].join(
              "\n",
            ),
          },
        ],
        structuredContent,
      };
    }
  }
}

export function createMcpServer(ctx: ToolContext): McpServer {
  const server = new McpServer(MCP_SERVER_INFO, {
    capabilities: { tools: {} },
    instructions: INSTRUCTIONS,
  });

  for (const def of MCP_TOOLS) {
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.schema.shape,
        annotations: {
          // Honest hints: a write is neither read-only nor idempotent, and
          // nothing here destroys anything.
          readOnlyHint: def.scope === "read",
          destructiveHint: false,
          idempotentHint: def.scope === "read",
        },
      },
      async (args) => render(await runTool(ctx, def, (args ?? {}) as Record<string, unknown>)),
    );
  }

  return server;
}
