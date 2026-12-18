import "server-only";
import { MCP_TOOL_DEFINITIONS } from "@/features/mcp/tools/tool-catalog";
import type { AnyToolDefinition, McpToolScope } from "@/features/mcp/contracts";

/**
 * The registered tool set.
 *
 * A plain array rather than a builder: the definition lives beside the domain
 * module it adapts, and this file exists only so the server and the rate limiter
 * agree on what is registered.
 */
export const MCP_TOOLS: readonly AnyToolDefinition[] = MCP_TOOL_DEFINITIONS;

/** Tool name → its scope, for choosing a rate-limit class before dispatch. */
export const MCP_TOOL_SCOPES: ReadonlyMap<string, McpToolScope> = new Map(
  MCP_TOOLS.map((tool) => [tool.name, tool.scope]),
);

/** Both names, for the contract test and for `tools/list` smoke checks. */
export const MCP_TOOL_NAMES: readonly string[] = MCP_TOOLS.map((tool) => tool.name);
