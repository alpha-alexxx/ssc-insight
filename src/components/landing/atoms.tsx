import { cn } from "@/components/ui/class-names";

/**
 * Shared link-button class strings for landing CTAs, mirroring Hairline Button
 * pill geometry over Next `Link` elements.
 */
const PILL =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-medium transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

/**
 * Link-styled pills that mirror the Hairline Button geometry (variants
 * primary / ghost / outline, 44px touch targets), so landing CTAs can stay
 * real anchors while reading as buttons.
 */
export const LINK_BUTTON = {
  primary: cn(PILL, "bg-primary px-6 py-3 text-sm text-primary-foreground hover:bg-primary/90"),
  ghost: cn(PILL, "px-4 py-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"),
  outline: cn(
    PILL,
    "px-5 py-3 text-sm text-foreground shadow-[inset_0_0_0_1px_var(--border)] hover:bg-accent",
  ),
  smPrimary: cn(PILL, "h-8 px-4 text-sm bg-primary text-primary-foreground hover:bg-primary/90"),
  smGhost: cn(PILL, "h-8 px-3 text-sm text-muted-foreground hover:bg-accent hover:text-foreground"),
} as const;
