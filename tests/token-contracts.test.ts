import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

/**
 * Token contract: every custom property referenced in src/ must resolve.
 *
 * Guards the 2026-12-10 revamp fix where an entire component-token layer
 * (--radius-*, --ease-out-soft, --elev-pop, --control-height*, …) had been
 * dropped from globals.css while 49 usages kept referencing it. The scan
 * lives in scripts/check-ui-tokens.ts (single source of truth); this test
 * runs its dangling check so CI enforces it on every change.
 */
const ROOT = join(import.meta.dirname, "..");

test("every var(--*) referenced in src/ is defined or assigned", () => {
  const out = execFileSync("npx", ["tsx", "scripts/check-ui-tokens.ts", "--dangling-only"], {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 120_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (!out.includes("PASS — every var(--*) reference resolves")) {
    throw new Error(`Dangling custom-property references found:\n${out}`);
  }
});
