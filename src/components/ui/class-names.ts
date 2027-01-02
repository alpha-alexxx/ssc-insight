import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const spacingSuffixes = [
  "attached",
  "related",
  "grouped",
  "region",
  "section",
  "control",
  "control-x",
  "control-y",
  "label",
  "panel",
  "card",
  "table-x",
  "table-y",
] as const;

const spacingClasses = (...prefixes: string[]) =>
  prefixes.flatMap((prefix) => spacingSuffixes.map((suffix) => `${prefix}-${suffix}`));

// Tailwind Merge only knows numeric spacing by default. Register the named
// relationship/component utilities so a caller's className can still override
// a primitive's default spacing without leaving two conflicting utilities.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      // Ask's route-local @utility type scale is a font-size, not a colour.
      // Registering it keeps `cn("text-ask text-foreground")` from dropping
      // the size as if the two classes were competing text colours.
      // The named house sizes need the same treatment.
      "font-size": [
        "text-ask",
        "text-ask-title-sm",
        "text-ask-title",
        "text-ask-display",
        "text-caption",
        "text-dense",
        "text-body",
      ],
      gap: spacingClasses("gap"),
      p: spacingClasses("p"),
      px: spacingClasses("px"),
      py: spacingClasses("py"),
      pt: spacingClasses("pt"),
      pr: spacingClasses("pr"),
      pb: spacingClasses("pb"),
      pl: spacingClasses("pl"),
      m: spacingClasses("m"),
      mx: spacingClasses("mx"),
      my: spacingClasses("my"),
      mt: spacingClasses("mt"),
      mr: spacingClasses("mr"),
      mb: spacingClasses("mb"),
      ml: spacingClasses("ml"),
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
