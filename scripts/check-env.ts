import { loadEnvConfig } from "@next/env";
import {
  formatEnvReport,
  validateEnv,
} from "../src/lib/env-core";

/**
 * The env doctor: verify every declared variable against the contract in
 * `src/lib/env-core.ts`.
 *
 * - `npm run check:env`            — blocking: exits 1 when a required
 *                                    variable is missing or invalid. Use it
 *                                    in a deploy pipeline or before starting
 *                                    work against a real database.
 * - `npm run check:env -- --warn-only` — prints the same report, always exits
 *                                    0. This is what `predev` runs, because
 *                                    a fresh clone legitimately has an empty
 *                                    environment and dev must still start.
 *
 * The report names variables and their status; it never prints a value, so
 * the output is safe to paste into an issue.
 */

const warnOnly = process.argv.includes("--warn-only");

// Same loading rules as prisma.config.ts: Next's own env loader, so
// .env, .env.local, .env.development and their variants resolve identically.
loadEnvConfig(process.cwd());

const report = validateEnv(process.env);
const setCount = report.vars.filter((v) => v.status === "ok").length;

console.log(formatEnvReport(report));
console.log(
  `\ncheck-env: ${setCount}/${report.vars.length} declared variables set, ` +
    `${report.blocking.length} blocking, ${report.warnings.length} warning(s).`,
);

if (report.blocking.length > 0 && !warnOnly) {
  console.log("check-env: FAILED (rerun with --warn-only to downgrade to warnings).");
  process.exit(1);
}
console.log(
  report.blocking.length > 0
    ? "check-env: PASSED with blocking findings downgraded to warnings (--warn-only)."
    : "check-env: PASSED.",
);
