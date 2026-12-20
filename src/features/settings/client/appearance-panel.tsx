"use client";
import { useId, useSyncExternalStore } from "react";
import { useTheme } from "next-themes";
import { Icon, PlainIcon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { AppearancePreview } from "@/features/settings/client/appearance-preview";
import { APPEARANCES, DENSITIES, THEMES } from "@/platform/theme-style";
import { useThemePrefs } from "@/components/ui/theme-style-provider";

const modes = [
  { value: "light", label: "Light", icon: <PlainIcon name="sun" size={14} /> },
  { value: "system", label: "System", icon: <PlainIcon name="computer" size={14} /> },
  { value: "dark", label: "Dark", icon: <PlainIcon name="moon" size={14} /> },
];
const subscribe = () => () => {};

/** Wait for hydration before drawing the selection restored from device storage. */
function AppearanceControls() {
  const { theme, setTheme, appearance, setAppearance, density, setDensity } = useThemePrefs();
  const { theme: mode, setTheme: setMode } = useTheme();
  const mounted = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const paletteGroup = useId();
  const surfaceGroup = useId();
  const size = "[&_button]:min-w-0 [&_button]:px-1 max-sm:h-12 max-sm:[&_button]:h-11";
  return (
    <div className="@container grid min-w-0 gap-5 text-[13px] text-foreground">
      <fieldset>
        <legend className="mb-2 font-medium">Color palette</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 @min-[620px]:grid-cols-6">
          {THEMES.map((t) => (
            <label
              key={t.id}
              title={t.description}
              className="flex cursor-pointer flex-col items-center gap-1.5 rounded-xl border border-border bg-background p-2 has-checked:border-primary has-checked:bg-accent has-focus-visible:outline-2 has-focus-visible:outline-ring"
            >
              <input
                className="sr-only"
                type="radio"
                name={paletteGroup}
                value={t.id}
                checked={mounted && theme === t.id}
                onChange={() => setTheme(t.id)}
              />
              <span
                aria-hidden
                className="block h-6 w-full rounded-full bg-primary bg-[image:var(--gradient-primary)]"
                data-theme={t.id}
                data-appearance={mounted ? appearance : "flat"}
              />
              <span className="flex items-center gap-1 text-xs">
                {mounted && theme === t.id && <PlainIcon name="check" size={12} />}
                {t.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset className="min-w-0">
        <legend className="mb-2 font-medium">Surface appearance</legend>
        <div className="grid gap-3 @min-[510px]:grid-cols-3">
          {APPEARANCES.map(({ value, label, description }) => (
            <label
              key={value}
              className="cursor-pointer overflow-hidden rounded-xl border border-border bg-card has-[input:not(:checked)]:hover:border-foreground/40 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-ring"
            >
              <input
                type="radio"
                className="sr-only"
                name={surfaceGroup}
                value={value}
                checked={mounted && appearance === value}
                onChange={() => setAppearance(value)}
                aria-label={label}
                aria-describedby={surfaceGroup + value}
              />
              <AppearancePreview appearance={value} />
              <span className="flex items-center justify-between gap-1 border-t border-border p-3">
                <span>
                  <span className="block font-medium">{label}</span>
                  <span id={surfaceGroup + value} className="block text-xs text-muted-foreground">
                    {description}
                  </span>
                </span>
                {mounted && appearance === value && (
                  <span
                    aria-hidden="true"
                    className="grid size-5 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"
                  >
                    <PlainIcon name="check" size={13} />
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div>
        <p className="mb-2 font-medium">Color mode</p>
        <SegmentedControl
          block
          className={size}
          label="Color mode"
          options={modes}
          value={mounted ? (mode ?? "system") : "system"}
          onValueChange={setMode}
        />
      </div>
      <div>
        <p className="mb-2 font-medium">Density</p>
        <SegmentedControl
          block
          className={size}
          label="Density"
          options={DENSITIES.map(({ value, label }) => ({ value, label }))}
          value={mounted ? density : "compact"}
          onValueChange={(next) => setDensity(next as typeof density)}
        />
        <p className="mt-2 text-xs text-muted-foreground">
          Compact is the workspace default. Roomy raises controls, panels and table spacing.
        </p>
      </div>
    </div>
  );
}

export function AppearancePanel() {
  return (
    <section
      aria-labelledby="appearance-heading"
      className="rounded-2xl bg-card text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]"
    >
      <div className="flex items-center gap-3 border-b border-border p-4 sm:p-6">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-accent-foreground">
          <Icon name="sparkles" size={18} style={{ color: "var(--primary)" }} />
        </span>
        <div>
          <h2 id="appearance-heading" className="text-base font-semibold text-foreground">
            Appearance
          </h2>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
            Changes apply instantly to your workspace on this device.
          </p>
        </div>
      </div>

      <div className="p-4 pt-3 sm:p-6 sm:pt-3">
        <AppearanceControls />
      </div>
    </section>
  );
}
