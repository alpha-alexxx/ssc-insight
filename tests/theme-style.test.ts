import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";
import {
  APPEARANCE_STORAGE_KEY,
  COLOR_MODE_STORAGE_KEY,
  normalizeAppearance,
  DEFAULT_THEME,
  DENSITIES,
  DENSITY_STORAGE_KEY,
  normalizeColorMode,
  normalizeDensity,
  PALETTE_STORAGE_KEY,
  resolveColorMode,
  THEMES,
  THEME_PREFS_SCRIPT,
  normalizeTheme,
  appearanceSignature,
  defaultAppearancePreferences,
  normalizeAppearancePreferences,
  reconcileAppearance,
  shouldSaveAppearance,
} from "../src/platform/theme-style";

type PrepaintOptions = {
  storage?: Record<string, string>;
  getItemThrows?: boolean;
  systemDark?: boolean;
};

function runPrepaintDetailed({
  storage: initialStorage = {},
  getItemThrows = false,
  systemDark = false,
}: PrepaintOptions = {}) {
  const dataset: Record<string, string> = {};
  const classes = new Set<string>();
  const style: Record<string, string> = {};
  const storage = new Map(Object.entries(initialStorage));

  vm.runInNewContext(THEME_PREFS_SCRIPT, {
    document: {
      documentElement: {
        dataset,
        classList: {
          toggle(name: string, force: boolean) {
            if (force) classes.add(name);
            else classes.delete(name);
          },
        },
        style,
      },
    },
    window: { matchMedia: () => ({ matches: systemDark }) },
    localStorage: {
      getItem(key: string) {
        if (getItemThrows) throw new Error("getItem unavailable");
        return storage.get(key) ?? null;
      },
      setItem() {
        /* prepaint script never writes in the new contract */
      },
    },
  });
  return { dataset, dark: classes.has("dark"), colorScheme: style.colorScheme };
}

function runPrepaint(options: PrepaintOptions = {}) {
  return runPrepaintDetailed(options).dataset;
}

test("default palette is graphite and needs no attribute", () => {
  assert.equal(DEFAULT_THEME, "graphite");
});

test("the six palettes carry unique ids", () => {
  const ids = THEMES.map((t) => t.id);
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, 6);
  for (const expected of ["terracotta", "blue", "lime", "violet", "rose", "graphite"] as const) {
    assert.ok(ids.includes(expected), `${expected} must exist`);
  }
});

test("palette metadata leaves swatch colors to the CSS theme", () => {
  for (const t of THEMES) {
    assert.equal(typeof t.label, "string");
    assert.equal(typeof t.description, "string");
    assert.equal("swatch" in t, false);
  }
});

test("normalizeTheme accepts valid ids and falls back to graphite", () => {
  for (const t of THEMES) assert.equal(normalizeTheme(t.id), t.id);
  assert.equal(normalizeTheme("orange"), DEFAULT_THEME);
  assert.equal(normalizeTheme(undefined), DEFAULT_THEME);
  assert.equal(normalizeTheme(42), DEFAULT_THEME);
});

test("prepaint sets data-theme=graphite by default", () => {
  assert.deepEqual(runPrepaint(), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "graphite",
  });
});

test("prepaint restores a saved palette", () => {
  assert.deepEqual(runPrepaint({ storage: { [PALETTE_STORAGE_KEY]: "terracotta" } }), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "terracotta",
  });
});

test("prepaint migrates the legacy orange palette to terracotta", () => {
  assert.deepEqual(runPrepaint({ storage: { "ssc.palette": "orange" } }), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "terracotta",
  });
});

test("prepaint ignores unknown values", () => {
  assert.deepEqual(runPrepaint({ storage: { [PALETTE_STORAGE_KEY]: "rainbow" } }), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "graphite",
  });
});

test("color mode resolves explicit light/dark and system before paint", () => {
  assert.deepEqual(runPrepaintDetailed({ storage: { [COLOR_MODE_STORAGE_KEY]: "dark" } }), {
    dataset: { appearance: "flat", colorMode: "dark", density: "compact", theme: "graphite" },
    dark: true,
    colorScheme: "dark",
  });
  assert.deepEqual(
    runPrepaintDetailed({ storage: { [COLOR_MODE_STORAGE_KEY]: "light" }, systemDark: true }),
    {
      dataset: { appearance: "flat", colorMode: "light", density: "compact", theme: "graphite" },
      dark: false,
      colorScheme: "light",
    },
  );
  assert.deepEqual(
    runPrepaintDetailed({ storage: { [COLOR_MODE_STORAGE_KEY]: "system" }, systemDark: true }),
    {
      dataset: { appearance: "flat", colorMode: "system", density: "compact", theme: "graphite" },
      dark: true,
      colorScheme: "dark",
    },
  );
});

test("color mode normalization and system resolution stay pure", () => {
  assert.equal(normalizeColorMode("light"), "light");
  assert.equal(normalizeColorMode("neon"), "system");
  assert.equal(resolveColorMode("system", true), "dark");
  assert.equal(resolveColorMode("system", false), "light");
  assert.equal(resolveColorMode("dark", false), "dark");
});

test("prepaint survives a throwing localStorage", () => {
  assert.deepEqual(runPrepaint({ getItemThrows: true }), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "graphite",
  });
});

test("globals.css defines all six palettes in both modes", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  // Graphite is the attribute-less default: :root carries light, .dark carries dark.
  assert.ok(/:root\s*{[^}]*--background:\s*oklch\(/.test(css), "graphite light block (:root)");
  assert.ok(/\.dark\s*{[^}]*--background:\s*oklch\(/.test(css), "graphite dark block (.dark)");
  for (const t of THEMES) {
    assert.ok(css.includes(`.dark [data-theme="${t.id}"]`), `${t.id} nested dark swatch`);
    if (t.id === "graphite") continue;
    assert.ok(css.includes(`[data-theme="${t.id}"]`), `${t.id} light block`);
    assert.ok(css.includes(`.dark[data-theme="${t.id}"]`), `${t.id} dark block`);
  }
});

test("appearance restores independently of palette, including legacy choices", () => {
  for (const palette of THEMES) {
    for (const appearance of ["flat", "subtle", "expressive", "unexpected", ""]) {
      const storage = { [PALETTE_STORAGE_KEY]: palette.id, [APPEARANCE_STORAGE_KEY]: appearance };
      const expected = appearance === "subtle" || appearance === "expressive" ? appearance : "flat";
      assert.equal(normalizeAppearance(appearance), expected);
      assert.deepEqual(runPrepaint({ storage }), {
        theme: palette.id,
        appearance: expected,
        colorMode: "system",
        density: "compact",
      });
    }
  }
  assert.deepEqual(
    runPrepaint({ storage: { "ssc.palette": "orange", [APPEARANCE_STORAGE_KEY]: "expressive" } }),
    { theme: "terracotta", appearance: "expressive", colorMode: "system", density: "compact" },
  );
});

test("density: compact is the default and roomy is the only other stop", () => {
  assert.equal(DENSITIES.length, 2);
  assert.deepEqual(
    DENSITIES.map((d) => d.value),
    ["compact", "roomy"],
  );
  assert.equal(normalizeDensity("roomy"), "roomy");
  assert.equal(normalizeDensity("compact"), "compact");
  assert.equal(normalizeDensity("cozy"), "compact");
  assert.equal(normalizeDensity(undefined), "compact");
});

test("density: prepaint defaults to compact and restores a saved value", () => {
  assert.deepEqual(runPrepaint(), {
    theme: "graphite",
    appearance: "flat",
    colorMode: "system",
    density: "compact",
  });
  assert.deepEqual(runPrepaint({ storage: { [DENSITY_STORAGE_KEY]: "roomy" } }), {
    theme: "graphite",
    appearance: "flat",
    colorMode: "system",
    density: "roomy",
  });
  assert.deepEqual(runPrepaint({ storage: { [DENSITY_STORAGE_KEY]: "spacious" } }), {
    theme: "graphite",
    appearance: "flat",
    colorMode: "system",
    density: "compact",
  });
});

test("density: prepaint survives a throwing localStorage", () => {
  assert.deepEqual(runPrepaint({ getItemThrows: true }), {
    appearance: "flat",
    colorMode: "system",
    density: "compact",
    theme: "graphite",
  });
});

test("density: globals.css re-bases Level 3 tokens only under data-density=roomy", () => {
  const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");
  const roomy = css.match(/\[data-density="roomy"\]\s*{([^}]*)}/);
  assert.ok(roomy, "roomy block exists");
  // Compact defaults equal historical shipped values (zero visual change on landing).
  assert.ok(/--control-height:\s*var\(--space-8\)/.test(css), "compact control height preserved");
  // Roomy must only override Level 3 decisions, never primitives or palettes.
  const roomyBody = roomy[1];
  assert.ok(!/--space-\d+:/.test(roomyBody), "roomy must not redefine spacing primitives");
  assert.ok(
    !/--background|--primary|--chart-\d/.test(roomyBody),
    "roomy must not redefine semantics",
  );
  assert.ok(/--control-height:\s*var\(--space-10\)/.test(roomyBody), "roomy raises control height");
  assert.ok(/--app-header-h:\s*var\(--space-13\)/.test(roomyBody), "roomy raises header height");
});

const chosenAppearance = {
  theme: "terracotta",
  appearance: "expressive",
  density: "roomy",
  mode: "dark",
} as const;

test("account preferences normalize per axis without resetting the other three", () => {
  assert.deepEqual(normalizeAppearancePreferences(chosenAppearance), chosenAppearance);
  assert.deepEqual(normalizeAppearancePreferences({ ...chosenAppearance, density: "cozy" }), {
    ...chosenAppearance,
    density: "compact",
  });
  assert.deepEqual(normalizeAppearancePreferences({ theme: "rainbow", mode: "neon" }), {
    theme: DEFAULT_THEME,
    appearance: "flat",
    density: "compact",
    mode: "system",
  });
  assert.deepEqual(normalizeAppearancePreferences(null), defaultAppearancePreferences());
});

test("a stored account row is adopted when the device has not changed mid-load", () => {
  const remote = normalizeAppearancePreferences(chosenAppearance);
  assert.deepEqual(reconcileAppearance(remote, defaultAppearancePreferences(), false), {
    kind: "adopt",
    preferences: remote,
  });
  assert.deepEqual(reconcileAppearance(remote, remote, false), { kind: "idle" });
});

test("a device edit made during the account load wins and is written back", () => {
  const remote = normalizeAppearancePreferences(chosenAppearance);
  const device = normalizeAppearancePreferences({ ...chosenAppearance, theme: "lime" });
  assert.deepEqual(reconcileAppearance(remote, device, true), {
    kind: "push",
    preferences: device,
  });
  assert.deepEqual(reconcileAppearance(null, device, true), { kind: "push", preferences: device });
});

test("a first sign-in seeds the account from a non-default device choice only", () => {
  assert.deepEqual(reconcileAppearance(null, defaultAppearancePreferences(), false), {
    kind: "idle",
  });
  const device = normalizeAppearancePreferences(chosenAppearance);
  assert.deepEqual(reconcileAppearance(null, device, false), { kind: "push", preferences: device });
});

test("only real changes are written to the account", () => {
  const device = normalizeAppearancePreferences(chosenAppearance);
  const saved = appearanceSignature(device);
  assert.equal(shouldSaveAppearance(device, saved), false);
  assert.equal(
    shouldSaveAppearance(
      normalizeAppearancePreferences({ ...chosenAppearance, mode: "light" }),
      saved,
    ),
    true,
  );
  // A default-looking account with no row yet is not worth a write.
  assert.equal(shouldSaveAppearance(defaultAppearancePreferences(), null), false);
  assert.equal(shouldSaveAppearance(device, null), true);
});
