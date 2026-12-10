/**
 * Dry run: node scripts/journal-reset.mjs
 * Execute: node scripts/journal-reset.mjs --execute
 * Set APP_URL and JOURNAL_SESSION_COOKIE for the signed-in account. The app
 * verifies the session; the script never accepts or submits a user identifier.
 * The deployment must contain the journal v2 migration before this utility runs.
 */
const args = process.argv.slice(2);
if (args.some((arg) => arg !== "--execute") || args.length > 1)
  throw new Error("Only --execute is supported; owner identifiers are never accepted.");
const base = new URL(process.env.APP_URL ?? "http://localhost:3000");
if (
  !["http:", "https:"].includes(base.protocol) ||
  base.username ||
  base.password ||
  base.pathname !== "/" ||
  base.search ||
  base.hash
)
  throw new Error("APP_URL must be the app origin.");
const cookie = process.env.JOURNAL_SESSION_COOKIE;
if (!cookie || /[\r\n]/.test(cookie))
  throw new Error("Set JOURNAL_SESSION_COOKIE to the current account session cookie.");
const execute = args.includes("--execute");
const response = await fetch(new URL("/api/journal/reset", base), {
  method: "POST",
  redirect: "error",
  headers: { Cookie: cookie, Origin: base.origin, "Content-Type": "application/json" },
  body: JSON.stringify({ execute }),
});
const result = await response.json();
if (!response.ok)
  throw new Error(
    `Journal reset failed (${response.status}): ${result.error?.message ?? "request refused"}`,
  );
if (result.data?.executed !== execute || !result.data?.counts)
  throw new Error("Unexpected journal reset response.");
console.log(JSON.stringify({ mode: execute ? "executed" : "dry-run", ...result.data }, null, 2));
