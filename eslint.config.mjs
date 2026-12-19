import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  // Trash boundary: mock attempts may only be queried through the repository
  // (and the trash service), because every read must carry `deletedAt: null`.
  // A new query written directly here would silently resurrect deleted mocks
  // in charts, search, or the AI context. `search.ts` is a reviewed exception:
  // its keyset pagination cannot go through the list builders, and it applies
  // the filter itself. The attempt write adapter is also reviewed: owner,
  // liveness, and record id participate in each same-statement write predicate.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "MemberExpression[property.name='mockAttempt']",
          message:
            "Keep mock-attempt access inside its reviewed attempt/backup/recovery repositories so owner and deletedAt predicates cannot drift.",
        },
      ],
      // Console debug output never ships: production bundles strip
      // log/debug/info via compiler.removeConsole, and warn/error are the
      // only sanctioned channels (server-side diagnostics).
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: [
      "src/features/attempts/server/attempt-repository.ts",
      "src/features/backup/server/backup-repository.ts",
      "src/features/recovery/trash-service.ts",
      "src/features/attempts/server/prisma-store.ts",
      "src/platform/search.ts",
    ],
    rules: { "no-restricted-syntax": "off" },
  },
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "next-env.d.ts",
    "src/generated/**",
    ".local/**",
    // Workspace tooling and content, not app source (also git-ignored).
    ".agents/**",
    "videos/**",
    // Local artifacts that are git-ignored but would otherwise bury `npm run
    // lint` under thousands of problems from a built app snapshot and
    // assistant skill scripts.
    "output/**",
    ".claude/**",
    "skills/**",
    // The installed DSH plugin package (design-skill kits), not app source.
    ".dsh-plugin/**",
  ]),
]);
