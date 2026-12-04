import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const SCRIPT = fileURLToPath(
  new URL("../scripts/mcp-check.mjs", import.meta.url),
);

const FAKE_FETCH = `
globalThis.fetch = async (_input, init) => {
  const call = JSON.parse(init.body);
  let result;
  if (call.method === "initialize") {
    result = {
      protocolVersion: "2024-11-05",
      serverInfo: { name: "ssc-insight", version: "1.0.0" },
    };
  } else if (call.method === "tools/list") {
    result = { tools: [{ name: "list_exams" }, { name: "get_overview" }] };
  } else if (call.method === "tools/call" && call.params.name === "get_overview") {
    result = {
      isError: true,
      content: [{ type: "text", text: "The workspace could not complete this request." }],
      structuredContent: {
        code: "TOOL_FAILED",
        message: "The workspace could not complete this request.",
      },
    };
  } else {
    result = {
      content: [{ type: "text", text: "Catalog loaded." }],
      structuredContent: { exams: [] },
    };
  }
  return new Response(
    JSON.stringify({ jsonrpc: "2.0", id: call.id, result }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
};
`;

test("mcp-check exits nonzero when a read tool returns an MCP tool error", () => {
  const preload = `--import=data:text/javascript,${encodeURIComponent(FAKE_FETCH)}`;
  const result = spawnSync(process.execPath, [SCRIPT], {
    encoding: "utf8",
    env: {
      NODE_ENV: "test",
      PATH: process.env.PATH ?? "",
      ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
      APP_URL: "http://127.0.0.1:9",
      SSC_MCP_TOKEN: `ssc_mcp_${"a".repeat(43)}`,
      NODE_OPTIONS: preload,
    },
  });

  const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
  assert.equal(result.error, undefined, output);
  assert.equal(result.status, 1, output);
  assert.match(output, /FAIL\s+tools\/call get_overview/);
  assert.match(output, /TOOL_FAILED/);
  assert.doesNotMatch(output, /The endpoint works with this token\./);
});
