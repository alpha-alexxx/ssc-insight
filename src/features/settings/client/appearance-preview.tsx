import { PlainIcon } from "@/components/ui/icon";
import type { AppearanceMode } from "@/platform/theme-style";

/** Decorative miniature. Each surface resolves its own fills against the current palette. */
export function AppearancePreview({ appearance }: { appearance: AppearanceMode }) {
  return (
    <span
      aria-hidden="true"
      data-appearance={appearance}
      className="pointer-events-none grid h-32 grid-cols-[23%_1fr] overflow-hidden bg-background bg-[image:var(--gradient-background)]"
    >
      <span className="flex flex-col gap-2 border-r border-sidebar-border bg-sidebar bg-[image:var(--gradient-sidebar)] px-[12%] py-3">
        <PlainIcon name="book" size={13} className="mb-1 text-foreground" />
        <span className="h-3 rounded-sm bg-primary bg-[image:var(--gradient-primary)]" />
        <span className="h-1 w-4/5 rounded-full bg-foreground/20" />
        <span className="h-1 w-2/3 rounded-full bg-foreground/20" />
        <span className="h-1 w-3/4 rounded-full bg-foreground/20" />
      </span>
      <span className="flex flex-col justify-between p-3">
        <span className="flex items-center justify-between">
          <span className="h-1.5 w-2/5 rounded-full bg-foreground/60" />
          <span className="grid h-4 w-1/4 place-items-center rounded bg-primary bg-[image:var(--gradient-primary)] text-primary-foreground">
            <PlainIcon name="plus" size={10} />
          </span>
        </span>
        <span className="flex h-12 flex-col justify-center gap-2 rounded-md border border-border bg-card bg-[image:var(--gradient-highlight)] px-2">
          <span className="h-1 w-2/5 rounded-full bg-foreground/35" />
          <span className="h-1.5 rounded-full bg-muted">
            <span className="block h-full w-2/3 rounded-full bg-primary bg-[image:var(--gradient-progress)]" />
          </span>
        </span>
        <span className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, day) => (
            <span
              key={day}
              className={
                day === 3
                  ? "h-5 rounded border border-primary bg-accent"
                  : "h-5 rounded border border-border bg-card"
              }
            />
          ))}
        </span>
      </span>
    </span>
  );
}
