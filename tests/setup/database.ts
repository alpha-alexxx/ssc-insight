/**
 * Route database-backed tests to an explicitly named disposable database.
 *
 * Loopback PostgreSQL is the local and CI default. A hosted test branch must
 * also set ALLOW_EXTERNAL_TEST_DATABASE=true, making that decision explicit in
 * the command and CI environment. Application variables are assigned only
 * after the target has passed this check.
 */
export function configureDisposableTestDatabase() {
  const target = process.env.TEST_DATABASE_URL;
  if (!target) {
    throw new Error(
      "TEST_DATABASE_URL is required. Use a disposable PostgreSQL database for tests.",
    );
  }
  const url = new URL(target);
  const loopback =
    url.hostname === "127.0.0.1" || url.hostname === "localhost" || url.hostname === "::1";
  if (!loopback && process.env.ALLOW_EXTERNAL_TEST_DATABASE !== "true") {
    throw new Error(
      "Refusing an external test database. Verify it is disposable, then set ALLOW_EXTERNAL_TEST_DATABASE=true.",
    );
  }
  process.env.DATABASE_URL = target;
  process.env.DATABASE_DRIVER = "pg";
}
