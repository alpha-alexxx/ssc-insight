"use client";

import Link from "next/link";
import { Icon } from "@/components/icon";
import { useIconDrive } from "@/components/icon-drive";
import { LINK_BUTTON } from "./atoms";

/**
 * The hero's call-to-action cluster — the one client island in the copy
 * column, because the primary CTA carries the animated sparkles glyph (the
 * only animated icon on the landing, on the most interactive surface there
 * is). Everything else in the hero is server-rendered.
 *
 * The CTAs stay real anchors (`/sign-up`, `/sign-in`, `#workspace`) so the
 * links, prefetch and middle-click behaviour are exactly what they were.
 */
export function HeroCtas() {
  // The primary link owns the gesture, so hovering the whole CTA plays the
  // sparkles — not just the glyph's own 16px box.
  const { triggers, Scope } = useIconDrive();
  return (
    <Scope>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Link href="/sign-up" {...triggers} className={LINK_BUTTON.primary}>
          <Icon name="sparkles" size={16} />
          Start For Free
        </Link>
        <Link href="/sign-in" className={LINK_BUTTON.ghost}>
          I already have an account
        </Link>
        <a href="#workspace" className={LINK_BUTTON.outline}>
          See the workspace
          <span aria-hidden="true">↓</span>
        </a>
      </div>
    </Scope>
  );
}
