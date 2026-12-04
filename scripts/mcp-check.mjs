/**
 * End-to-end check of the remote MCP endpoint with a real personal token.
 *
 * The status panel's sweep proves `/api/mcp` is mounted (it asks for a method
 * the route does not export and expects Next's 405). It deliberately does NOT
 * authenticate: a status check that spends somebody's token is a different kind
 * of probe. So the one question the panel cannot answer — "does MY token
 * actually work?" — is answered here.
 *
 * Usage:
 *
 *   SSC_MCP_TOKEN=ssc_mcp_… node scripts/mcp-check.mjs
 *   SSC_MCP_TOKEN=… APP_URL=https://ssc-insight.vercel.app node scripts/mcp-check.mjs
 *
 * Exits non-zero on the first failure, with the server's own JSON-RPC message,
 * so it is usable as a smoke test in CI or by hand before asking "why is my MCP
 * client not working".
 */

const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const token = process.env.SSC_MCP_TOKEN?.trim();

if (!token) {
  console.error(
    "SSC_MCP_TOKEN is required. Mint one in Settings → Connections\n" +
      "  (Read only is enough for this check).",
  );
  process.exit(2);
}

/**
 * The URL is pasted into clients by hand, so a trailing slash or a wrong case
 * is a realistic mistake. `/api/MCP` is redirected to the real address by the
 * proxy; a trailing slash is not, so it is stripped here rather than reported.
 */
const endpoint = `${base}/api/mcp`;

let nextId = 1;

async function rpc(method, params) {
  const id = nextId++;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      // The transport is JSON but advertises both, as the spec requires.
      Accept: "application/json, text/event-stream",
    },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }),
  });

  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    // An HTML body here means the request never reached the route: a wrong host,
    // deployment protection, or a redirect followed into a page. Say so plainly
    // instead of printing a JSON parse error.
    throw new Error(
      `${method}: expected JSON-RPC, got ${response.status} ${response.headers.get("content-type") ?? "?"}\n` +
        `  first 200 chars: ${text.slice(0, 200)}`,
    );
  }

  if (body.error) {
    const hint =
      response.status === 401
        ? "\n  The token is missing, unknown, revoked or expired. They are indistinguishable by design."
        : "";
    throw new Error(
      `${method}: ${response.status} ${body.error.code} — ${body.error.message}${hint}`,
    );
  }
  if (!response.ok) throw new Error(`${method}: HTTP ${response.status}`);

  const result = body.result;
  if (result?.isError === true) {
    const code = result.structuredContent?.code;
    const message = Array.isArray(result.content)
      ? result.content
          .filter((item) => item?.type === "text" && typeof item.text === "string")
          .map((item) => item.text)
          .join("\n")
      : "";
    throw new Error(
      `${method}: ${code ?? "MCP_TOOL_ERROR"} — ${message || "The MCP tool returned an error."}`,
    );
  }
  return result;
}

/** A step prints its own one-line result, so a failure is attributable. */
async function step(label, run) {
  try {
    const value = await run();
    console.log(`  ok    ${label}`);
    return value;
  } catch (error) {
    console.log(`  FAIL  ${label}`);
    console.error(`\n${error.message}\n`);
    process.exit(1);
  }
}

console.log(`MCP endpoint: ${endpoint}`);

const init = await step("initialize", () =>
  rpc("initialize", {
    protocolVersion: "2024-11-05",
    capabilities: {},
    clientInfo: { name: "ssc-insight-check", version: "1.0.0" },
  }),
);

const server = init.serverInfo ?? {};
console.log(
  `        server: ${server.name ?? "?"} ${server.version ?? ""}`.trimEnd() +
    ` · protocol ${init.protocolVersion ?? "?"}`,
);

if (init.instructions) {
  const first = init.instructions.split(/(?<=\.)\s/)[0];
  console.log(`        instructions: ${first}`);
}

const tools = await step("tools/list", () => rpc("tools/list"));
const names = (tools.tools ?? []).map((tool) => tool.name);
console.log(`        ${names.length} tools: ${names.join(", ")}`);

// `list_exams` reads the static catalog, so it proves dispatch without touching
// a single account row. A read-only token may call it too.
await step("tools/call list_exams", () =>
  rpc("tools/call", { name: "list_exams", arguments: {} }),
);

// The account-scoped read: proves the token resolves to a real workspace.
await step("tools/call get_overview", () =>
  rpc("tools/call", { name: "get_overview", arguments: {} }),
);

console.log("\nThe endpoint works with this token.");
