/** Structural rules that hold across the application. Existing failures are
 * recorded in the baseline; any new dependency that breaks these rules fails
 * the architecture check. Feature-to-feature visibility is checked by
 * scripts/check-architecture.mjs because it needs both import paths. */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "shared-code-points-at-feature-code",
      severity: "error",
      from: {
        // Generic controls and shared UI state cannot acquire product-domain
        // dependencies. Feature-aware compositions under components and
        // platform services may depend on public feature interfaces.
        path: "^src/(components/ui|stores)/",
      },
      to: { path: "^src/features/" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "src/generated/" },
    tsConfig: { fileName: "tsconfig.json" },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: {
      extensions: [".ts", ".tsx", ".mts", ".cts", ".js", ".mjs", ".cjs", ".json"],
    },
  },
};
