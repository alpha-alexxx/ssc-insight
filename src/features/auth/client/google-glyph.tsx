"use client";

import { PlainIcon } from "@/components/ui/icon";

/**
 * Google sign-in mark — the animated Hugeicons Google glyph, shared by every
 * Google affordance so they all carry the same mark.
 */
export function GoogleGlyph({ size = 14 }: { size?: number }) {
  return <PlainIcon name="google" size={size} className="shrink-0" />;
}
