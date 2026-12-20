/** Stylelint configuration — SSCINSIGHT engineering standards.
 *
 * Scope (Phase 2): general CSS quality via stylelint-config-standard, with
 * codestyle-compatible relaxations for the existing hand-authored sheets.
 * The px-prohibition gate is enforced by scripts/check-px-baseline.mjs
 * (`npm run lint:px`), which carries a shrinking file:line baseline of
 * pre-existing authored px values (docs/design-system/css-audit.md §4).
 *
 * Tailwind v4 at-rules are registered so they are not flagged unknown.
 */
module.exports = {
  extends: ["stylelint-config-standard"],
  ignoreFiles: ["src/generated/**", "node_modules/**", ".next/**"],
  rules: {
    "comment-empty-line-before": null,
    "no-empty-source": null,
    "at-rule-no-unknown": [
      true,
      {
        ignoreAtRules: [
          "theme",
          "theme inline",
          "utility",
          "variant",
          "custom-variant",
          "source",
          "plugin",
          "config",
          "reference",
        ],
      },
    ],
    "custom-property-empty-line-before": null,
    "declaration-empty-line-before": null,
    "rule-empty-line-before": null,
    "media-feature-range-notation": null,
    "selector-class-pattern": null, // Tailwind utilities and CSS-module classes
    "keyframes-name-pattern": null, // `ui-*` convention enforced by review
    "function-no-unknown": [
      true,
      { ignoreFunctions: ["light-dark", "color-mix", "oklch", "theme"] },
    ],
    "import-notation": null,
    // rem conversion of px values needs full precision (0.03125rem = 0.5px)
    "number-max-precision": 5,
    // The token system uses oklch() with plain numbers (l c h) — the legacy
    // ADR-002 token format — so require modern notation off:
    "lightness-notation": null,
    "hue-degree-notation": null,
    // Hand-authored sheets intentionally repeat/reorder selectors for
    // readability; specificity ordering is reviewed, not linted:
    "no-descending-specificity": null,
    "no-duplicate-selectors": null,
    // CSS Modules: :global/:local are postcss-modules syntax, not unknown.
    "selector-pseudo-class-no-unknown": [true, { ignorePseudoClasses: ["global", "local"] }],
    // Intentional duplicate fallbacks (box-decoration-break, -webkit-backdrop
    // pairs) are a deliberate progressive-enhancement pattern in these sheets.
    "declaration-block-no-duplicate-properties": null,
  },
};
