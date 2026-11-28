import { config } from "zod";

/**
 * Zod v4 compiles schemas to JS through `new Function("")` unless told not
 * to, and its JIT-support probe runs that constructor even before deciding
 * to fall back — under this app's production CSP (`script-src` without
 * `'unsafe-eval'`) every probe fires a `securitypolicyviolation` for the
 * chunk even though the throw is swallowed and parsing works via the
 * interpreter.
 *
 * The app's schemas are small and parse counts are modest, so the whole
 * client opts into `jitless`: no eval is ever constructed, the CSP stays
 * strict, and parse cost is unchanged in practice.
 *
 * Import this module for its side effect, before any schema parses — it is
 * wired into the root client provider, which mounts on every page.
 */
config({ jitless: true });
