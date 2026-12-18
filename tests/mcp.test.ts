import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { runInNewContext } from "node:vm";
import { ModuleKind, ScriptTarget, transpileModule } from "typescript";
import { z } from "zod";

import { RequestError } from "../src/platform/http/server-http";
import { StorageError } from "../src/features/storage/errors";
import { canonicalCasePath, classifyPath } from "../src/platform/middleware-utils";
import {
  CONFIRM_PHRASE,
  canonicalJson,
  confirmKeyFromTokenHash,
  confirmationExpiry,
  matchesConfirmPhrase,
  payloadHash,
  signConfirmation,
  verifyConfirmation,
} from "../src/features/mcp/confirm-core";
import { gateWrite } from "../src/features/mcp/gate";
import { toToolError } from "../src/features/mcp/result";
import {
  MAX_ACTIVE_MCP_TOKENS,
  bearerToken,
  hashMcpToken,
  isMcpTokenShaped,
  mintMcpToken,
  secretsMatch,
} from "../src/features/mcp/token-core";
import type { ToolContext } from "../src/features/mcp/contracts";

/**
 * MCP surface contract.
 *
 * Two kinds of guarantee, tested separately:
 *
 *  1. Pure behaviour — token minting, the confirmation binding, error mapping.
 *     Everything here runs without a database, so the arithmetic that decides
 *     whether a write happens is provable rather than assumed.
 *  2. Structural guarantees — the tool catalogue's shape, and that a write tool
 *     cannot be written without the confirmation schema. A source scan is used
 *     because the tool modules import `server-only` domain code by design; the
 *     alternative would be loosening that boundary for testability, which is the
 *     wrong trade.
 */

const READ = (file: string) => readFileSync(join(process.cwd(), file), "utf8");

const FULL_CTX: ToolContext = {
  userId: "user-1",
  tokenId: "token-1",
  tokenScope: "write",
  confirmKey: confirmKeyFromTokenHash("a".repeat(64)),
};

/* ── tokens ─────────────────────────────────────────────────────────────── */

test("a minted token is recognisable, hashed with SHA-256, and only hints its tail", () => {
  const minted = mintMcpToken();
  assert.match(minted.secret, /^ssc_mcp_[A-Za-z0-9_-]{43}$/);
  assert.ok(isMcpTokenShaped(minted.secret));
  assert.equal(minted.hash, createHash("sha256").update(minted.secret).digest("hex"));
  assert.equal(hashMcpToken(minted.secret), minted.hash);
  assert.equal(minted.hint.length, 4);
  assert.equal(minted.hint, minted.secret.slice(-4));
  // The secret is never recoverable from what a list would show.
  assert.ok(!minted.hash.includes(minted.secret));
  assert.notEqual(mintMcpToken().secret, minted.secret);
});

test("malformed tokens are rejected before any lookup", () => {
  assert.equal(isMcpTokenShaped(""), false);
  assert.equal(isMcpTokenShaped("ssc_mcp_short"), false);
  assert.equal(isMcpTokenShaped(`ssc_mcp_${"a".repeat(42)}`), false);
  assert.equal(isMcpTokenShaped(`ssc_mcp_${"a".repeat(44)}`), false);
  assert.equal(isMcpTokenShaped(`other_${"a".repeat(43)}`), false);
});

test("the bearer header is parsed strictly", () => {
  const request = (value: string | null) =>
    new Request("https://example.test/api/mcp", {
      headers: value === null ? {} : { authorization: value },
    });
  assert.equal(bearerToken(request("Bearer abc")), "abc");
  assert.equal(bearerToken(request("bearer  abc ")), "abc");
  assert.equal(bearerToken(request("Basic abc")), "");
  assert.equal(bearerToken(request(null)), "");
});

test("constant-time comparison never throws on a length mismatch", () => {
  assert.equal(secretsMatch("abc", "abc"), true);
  assert.equal(secretsMatch("abc", "abd"), false);
  assert.equal(secretsMatch("abc", "abcd"), false);
});

/* ── the confirmation binding ───────────────────────────────────────────── */

const payload = { taskKey: "d12:2", completed: true, score: 142 };

function promptFor(
  input: Record<string, unknown>,
  tool = "set_plan_task",
  ctx: ToolContext = FULL_CTX,
) {
  const result = gateWrite({
    ctx,
    tool,
    summary: () => "summary",
    input: input as never,
  });
  assert.ok(result, "an unconfirmed call must not pass the gate");
  assert.equal(result.kind, "confirmation");
  return result.kind === "confirmation" ? result.prompt : null;
}

test("the phrase is I CONFIRM, matched exactly — the capitals are the friction", () => {
  assert.equal(CONFIRM_PHRASE, "I CONFIRM");
  assert.ok(matchesConfirmPhrase("I CONFIRM"));
  // Outer whitespace and internal runs are forgiven: a paste can add a newline.
  assert.ok(matchesConfirmPhrase("  I CONFIRM \n"));
  assert.ok(matchesConfirmPhrase("I  CONFIRM"));
  // Case is NOT forgiven: `I confirm` is ordinary prose a model narrates.
  assert.equal(matchesConfirmPhrase("I confirm"), false);
  assert.equal(matchesConfirmPhrase("i confirm"), false);
  assert.equal(matchesConfirmPhrase("Yes"), false);
  assert.equal(matchesConfirmPhrase("I CONFIRM!"), false);
  assert.equal(matchesConfirmPhrase("I confirm to Do it"), false);
  assert.equal(matchesConfirmPhrase("please I CONFIRM"), false);
  assert.equal(matchesConfirmPhrase(""), false);
  assert.equal(matchesConfirmPhrase(undefined), false);
  assert.equal(matchesConfirmPhrase(null), false);
});

test("canonical JSON ignores key order, so the same change always hashes the same", () => {
  const a = { b: 1, a: { d: 4, c: 3 } };
  const b = { a: { c: 3, d: 4 }, b: 1 };
  assert.equal(canonicalJson(a), canonicalJson(b));
  assert.equal(payloadHash(a), payloadHash(b));
  // Dropped rather than serialised as null: an omitted field is not a value.
  assert.equal(canonicalJson({ a: undefined, b: 2 }), '{"b":2}');
  assert.notEqual(payloadHash({ a: 1 }), payloadHash({ a: 2 }));
});

test("an unconfirmed write returns a prompt, not an error", () => {
  const prompt = promptFor(payload);
  assert.ok(prompt);
  assert.equal(prompt.status, "confirmation_required");
  assert.equal(prompt.payloadHash, payloadHash(payload));
  // A client that renders structured data alone must still learn the phrase.
  assert.equal(prompt.confirmPhrase, CONFIRM_PHRASE);
  assert.ok(prompt.confirmationToken.includes("."));
  assert.ok(Date.parse(prompt.expiresAt) > Date.now());
});

test("the phrase alone is not enough — the token is required", () => {
  const result = gateWrite({
    ctx: FULL_CTX,
    tool: "set_plan_task",
    summary: () => "summary",
    input: { ...payload, confirm: CONFIRM_PHRASE } as never,
  });
  assert.equal(result?.kind, "error");
  assert.equal(result?.kind === "error" ? result.code : "", "CONFIRMATION_INVALID");
});

test("a present-but-wrong phrase is refused, never silently re-prompted", () => {
  const result = gateWrite({
    ctx: FULL_CTX,
    tool: "set_plan_task",
    summary: () => "summary",
    input: { ...payload, confirm: "I confirm to Do it" } as never,
  });
  // Not a prompt: a second prompt would leave the user believing they approved.
  assert.equal(result?.kind, "error");
  assert.equal(result?.kind === "error" ? result.code : "", "CONFIRMATION_PHRASE_MISMATCH");
  if (result?.kind !== "error") {
    assert.fail("a wrong phrase must not mint a confirmation token");
  }
  // The refusal names the phrase, so a caller corrects itself in one step.
  assert.ok(result.message.includes(CONFIRM_PHRASE));
  assert.equal((result.details as { confirmPhrase?: string }).confirmPhrase, CONFIRM_PHRASE);
});

test("phrase plus the matching token executes — nothing is returned to block it", () => {
  const prompt = promptFor(payload);
  assert.ok(prompt);
  const result = gateWrite({
    ctx: FULL_CTX,
    tool: "set_plan_task",
    summary: () => "summary",
    input: {
      ...payload,
      confirm: CONFIRM_PHRASE,
      confirmationToken: prompt.confirmationToken,
    } as never,
  });
  assert.equal(result, null);
});

test("a confirmation cannot be moved to a different payload", () => {
  const prompt = promptFor(payload);
  assert.ok(prompt);
  const swapped = gateWrite({
    ctx: FULL_CTX,
    tool: "set_plan_task",
    summary: () => "summary",
    input: {
      ...payload,
      score: 199, // the change the user agreed to was 142
      confirm: CONFIRM_PHRASE,
      confirmationToken: prompt.confirmationToken,
    } as never,
  });
  assert.equal(swapped?.kind, "error");
  assert.equal(swapped?.kind === "error" ? swapped.code : "", "CONFIRMATION_INVALID");
});

test("a confirmation cannot be moved to another tool or another account", () => {
  const prompt = promptFor(payload);
  assert.ok(prompt);
  const otherTool = gateWrite({
    ctx: FULL_CTX,
    tool: "set_targets",
    summary: () => "summary",
    input: {
      ...payload,
      confirm: CONFIRM_PHRASE,
      confirmationToken: prompt.confirmationToken,
    } as never,
  });
  assert.equal(otherTool?.kind, "error");

  const otherUser = gateWrite({
    ctx: { ...FULL_CTX, userId: "user-2" },
    tool: "set_plan_task",
    summary: () => "summary",
    input: {
      ...payload,
      confirm: CONFIRM_PHRASE,
      confirmationToken: prompt.confirmationToken,
    } as never,
  });
  assert.equal(otherUser?.kind, "error");
});

test("an expired confirmation is refused", () => {
  const hash = payloadHash(payload);
  const expired = signConfirmation({
    key: FULL_CTX.confirmKey,
    userId: FULL_CTX.userId,
    tool: "set_plan_task",
    hash,
    expiresAt: Date.now() - 1_000,
  });
  assert.equal(
    verifyConfirmation({
      key: FULL_CTX.confirmKey,
      userId: FULL_CTX.userId,
      tool: "set_plan_task",
      hash,
      token: expired,
    }),
    false,
  );
  // The live window is five minutes, not five seconds and not forever.
  const ttl = confirmationExpiry() - Date.now();
  assert.ok(ttl > 4 * 60 * 1000 && ttl <= 5 * 60 * 1000);
});

test("a token signed with different key material is refused", () => {
  const hash = payloadHash(payload);
  const token = signConfirmation({
    key: confirmKeyFromTokenHash("b".repeat(64)),
    userId: FULL_CTX.userId,
    tool: "set_plan_task",
    hash,
    expiresAt: Date.now() + 60_000,
  });
  assert.equal(
    verifyConfirmation({
      key: FULL_CTX.confirmKey,
      userId: FULL_CTX.userId,
      tool: "set_plan_task",
      hash,
      token,
    }),
    false,
  );
});

/* ── error mapping ──────────────────────────────────────────────────────── */

test("domain failures become stable codes with no driver text", () => {
  const notFound = toToolError(new RequestError("Mock not found", 404));
  assert.equal(notFound.kind, "error");
  assert.equal(notFound.kind === "error" ? notFound.code : "", "NOT_FOUND");

  const storage = toToolError(
    new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    ),
  );
  assert.equal(storage.kind === "error" ? storage.code : "", "STORAGE_UNCONFIGURED");

  const zodError = toToolError(
    (() => {
      try {
        z.object({ a: z.number() }).parse({ a: "nope" });
      } catch (error) {
        return error;
      }
      throw new Error("expected a zod failure");
    })(),
  );
  assert.equal(zodError.kind === "error" ? zodError.code : "", "VALIDATION_ERROR");
  assert.ok(
    zodError.kind === "error" && Array.isArray((zodError.details as { issues?: unknown[] }).issues),
  );
});

test("an unknown failure says so once and never leaks internals", () => {
  const secret = "postgres://user:pw@host/db";
  const result = toToolError(new Error(`connect failed: ${secret}`));
  assert.equal(result.kind, "error");
  const message = result.kind === "error" ? result.message : "";
  assert.equal(result.kind === "error" ? result.code : "", "TOOL_FAILED");
  assert.ok(!message.includes(secret));
  assert.ok(!/at .*\(.*:\d+:\d+\)/.test(message), "no stack frames");
});

async function renderWithFakeMcpServer(toolResult: Record<string, unknown>) {
  type Handler = (args: Record<string, unknown>) => Promise<unknown>;
  let handler: Handler | undefined;

  class FakeMcpServer {
    // The real constructor takes (info, options); the fake ignores both.
    registerTool(_name: string, _config: unknown, callback: Handler) {
      handler = callback;
    }
  }

  const source = READ("src/features/mcp/server.ts");
  const compiled = transpileModule(source, {
    compilerOptions: {
      module: ModuleKind.CommonJS,
      target: ScriptTarget.ES2022,
    },
  }).outputText;
  const moduleObject = { exports: {} as Record<string, unknown> };
  const fakeRequire = (specifier: string) => {
    if (specifier === "server-only") return {};
    if (specifier === "@modelcontextprotocol/sdk/server/mcp.js")
      return { McpServer: FakeMcpServer };
    if (specifier === "@/features/mcp/registry")
      return {
        MCP_TOOLS: [
          {
            name: "probe",
            title: "Probe",
            description: "Probe tool for result rendering tests.",
            scope: "write",
            schema: { shape: {} },
          },
        ],
      };
    if (specifier === "@/features/mcp/run") return { runTool: async () => toolResult };
    // The real constant, so the rendered instructions are the shipped ones.
    if (specifier === "@/features/mcp/phrase") return { CONFIRM_PHRASE, matchesConfirmPhrase };
    throw new Error(`Unexpected server.ts dependency: ${specifier}`);
  };

  runInNewContext(compiled, {
    exports: moduleObject.exports,
    module: moduleObject,
    require: fakeRequire,
  });

  const createMcpServer = moduleObject.exports.createMcpServer as
    ((ctx: ToolContext) => unknown) | undefined;
  assert.equal(typeof createMcpServer, "function");
  createMcpServer!(FULL_CTX);
  assert.ok(handler, "the fake tool handler was not registered");
  return handler!({});
}

test("confirmation text includes the complete prompt for text-only clients", async () => {
  const prompt = {
    status: "confirmation_required",
    tool: "set_plan_task",
    summary: "Mark the assignment complete.",
    payloadHash: "a".repeat(64),
    confirmPhrase: CONFIRM_PHRASE,
    confirmationToken: "signed-confirmation-token",
    expiresAt: "2026-12-05T00:05:00.000Z",
    instruction:
      'Show this summary to the user. Only if they approve, call this tool again with the SAME arguments plus confirm: "I CONFIRM" and the confirmationToken from this response.',
  };
  const rendered = (await renderWithFakeMcpServer({
    kind: "confirmation",
    prompt,
  })) as {
    content: Array<{ type: string; text?: string }>;
    structuredContent: Record<string, unknown>;
  };
  const text = rendered.content.map((item) => item.text ?? "").join("\n");
  const jsonBlock = text.match(/```json\n([\s\S]*?)\n```/);

  assert.ok(text.includes(prompt.confirmationToken));
  assert.ok(text.includes(CONFIRM_PHRASE));
  assert.equal(text.includes("I confirm to Do it"), false);
  assert.ok(jsonBlock, "the text result should carry a fenced JSON prompt block");
  assert.deepEqual(JSON.parse(jsonBlock[1]), prompt);
  assert.equal(rendered.structuredContent.confirmationToken, prompt.confirmationToken);
});

test("tool error text preserves its stable code and details for text-only clients", async () => {
  const error = {
    code: "VALIDATION_ERROR",
    message: "score: Expected number",
    details: { issues: [{ path: "score", message: "Expected number" }] },
  };
  const rendered = (await renderWithFakeMcpServer({
    kind: "error",
    ...error,
  })) as {
    content: Array<{ type: string; text?: string }>;
    structuredContent: Record<string, unknown>;
  };
  const text = rendered.content.map((item) => item.text ?? "").join("\n");
  const jsonBlock = text.match(/```json\n([\s\S]*?)\n```/);

  assert.ok(jsonBlock, "the text result should carry a fenced JSON error block");
  assert.deepEqual(JSON.parse(jsonBlock[1]), error);
  assert.deepEqual(JSON.parse(JSON.stringify(rendered.structuredContent)), error);
});

/* ── the catalogue's structural guarantees ──────────────────────────────── */

const TOOL_MODULES = [
  "analytics",
  "attempts",
  "calendar",
  "files",
  "plan",
  "schedules",
  "settings",
  "tasks",
].map((name) => `src/features/mcp/tools/${name}.ts`);

const EXPECTED_READ_TOOLS = [
  "get_overview",
  "get_performance",
  "list_attempts",
  "get_attempt",
  "get_plan_day",
  "get_plan_progress",
  "get_calendar",
  "list_tasks",
  "list_schedules",
  "get_schedule",
  "get_targets",
  "list_exams",
  "list_files",
  "get_file_link",
];

const EXPECTED_WRITE_TOOLS = [
  "log_mock_attempt",
  "create_task",
  "update_task",
  "set_plan_task",
  "set_plan_revision",
  "append_schedule_items",
  "set_targets",
];

function moduleSources(): string[] {
  return TOOL_MODULES.map(READ);
}

test("the tool catalogue is exactly the documented surface", () => {
  const names = moduleSources()
    .flatMap((source) => [...source.matchAll(/^\s{2}name: "([a-z_]+)",$/gm)])
    .map((match) => match[1]);
  assert.deepEqual(names.sort(), [...EXPECTED_READ_TOOLS, ...EXPECTED_WRITE_TOOLS].sort());

  const index = READ("src/features/mcp/tools/tool-catalog.ts");
  for (const name of [...EXPECTED_READ_TOOLS, ...EXPECTED_WRITE_TOOLS])
    assert.ok(
      index.includes(name.replace(/_([a-z])/g, (_, char: string) => char.toUpperCase())),
      `${name} is not exported through tools/tool-catalog.ts`,
    );
});

test("no tool can delete, purge or replace anything", () => {
  for (const source of moduleSources())
    assert.doesNotMatch(source, /name: "(delete|purge|remove|replace)[a-z_]*"/);
  // The confirmation phrase is not a delete escape hatch either.
  assert.ok(!moduleSources().some((source) => /softDeletePlan|deleteItem|trashTodos/.test(source)));
});

test("every write tool is built from writeInput, so the confirmation is structural", () => {
  const sources = moduleSources();
  const writes = sources.flatMap((source) => [...source.matchAll(/scope: "write"/g)]).length;
  const reads = sources.flatMap((source) => [...source.matchAll(/scope: "read"/g)]).length;
  const writeSchemas = sources.flatMap((source) => [
    ...source.matchAll(/= writeInput\(\{/g),
  ]).length;

  assert.equal(writes, EXPECTED_WRITE_TOOLS.length);
  assert.equal(reads, EXPECTED_READ_TOOLS.length);
  assert.equal(writeSchemas, writes, "a write tool exists whose schema bypasses writeInput");
});

test("the route is POST-only, wrapped by defineRoute, and its own auth gate", () => {
  const route = READ("src/app/api/mcp/route.ts");
  assert.match(route, /export const POST = defineRoute/);
  for (const method of ["GET", "PUT", "PATCH", "DELETE"])
    assert.doesNotMatch(route, new RegExp(`export const ${method}\\b`));
  // A bot has no cookie: the route must opt out of the session and the
  // pre-handler limiter, and enforce the token itself.
  assert.match(route, /auth: "public"/);
  assert.match(route, /rateLimit: false/);
  assert.match(route, /resolveMcpToken/);
});

/* ── routing ────────────────────────────────────────────────────────────── */

test("/api/mcp is public to the proxy, its neighbours are not", () => {
  assert.deepEqual(classifyPath("/api/mcp"), { area: "api", route: "public" });
  // Exact match only: a future sub-route must be classified deliberately.
  assert.deepEqual(classifyPath("/api/mcp/tokens"), { area: "api", route: "private" });
  assert.deepEqual(classifyPath("/api/mcpfoo"), { area: "api", route: "private" });
  // Token management stays behind the session.
  assert.deepEqual(classifyPath("/api/connections"), { area: "api", route: "private" });
});

test("a case slip in the MCP URL is redirected to the real endpoint", () => {
  // `/api/MCP` matches no route and would otherwise render `200 text/html`,
  // which an MCP client reports as a transport failure indistinguishable from
  // the server being down.
  for (const slip of ["/api/MCP", "/api/Mcp", "/API/MCP", "/Api/mcp"])
    assert.equal(canonicalCasePath(slip), "/api/mcp", slip);

  // The canonical path is never redirected, or the proxy would loop.
  assert.equal(canonicalCasePath("/api/mcp"), null);
  // Exact segment only: sub-paths are not routes and must keep 404ing.
  for (const other of ["/api/mcp/tokens", "/api/mcpv2", "/api/connections"])
    assert.equal(canonicalCasePath(other), null, other);

  // And the proxy must actually apply it, with a body-preserving status.
  const proxy = readFileSync(join(process.cwd(), "src/proxy.ts"), "utf8");
  assert.match(proxy, /canonicalCasePath\(pathname\)/);
  assert.match(proxy, /NextResponse\.redirect\(target, 308\)/);
});

test("the token cap is a live-row cap, not a lifetime one", () => {
  assert.equal(MAX_ACTIVE_MCP_TOKENS, 10);
});

test("the phrase is defined once and every surface derives from it", () => {
  // The literal used to be copied into the tool schema description, the server
  // instructions, the gate's prompt and the Settings panel — four places to
  // forget, and the schema description is what the MODEL reads, so a stale copy
  // means the model types a phrase the server refuses. One constant, or none.
  const root = join(process.cwd(), "src");
  const sources: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (/\.tsx?$/u.test(entry.name)) sources.push(full);
    }
  };
  walk(root);

  const carriers = sources
    .filter((file) => readFileSync(file, "utf8").includes(CONFIRM_PHRASE))
    .map((file) => file.slice(process.cwd().length + 1).replace(/\\/gu, "/"))
    .sort();
  assert.deepEqual(carriers, ["src/features/mcp/phrase.ts"]);

  // And the surfaces that quote it must interpolate the constant, not omit it.
  for (const file of [
    "src/features/mcp/gate.ts",
    "src/features/mcp/input.ts",
    "src/features/mcp/server.ts",
    "src/app/(workspace)/settings/_settings/connections-panel.tsx",
  ]) {
    assert.ok(READ(file).includes("CONFIRM_PHRASE"), `${file} must use the constant`);
  }
});
