import { guardedPush } from "@/platform/navigation-guard";

/**
 * Where a guarded push is heading, readable while its `ssc:before-navigation`
 * event is being dispatched. The event itself carries no destination, so a page
 * that stops the navigation to ask about unsaved edits reads it here and can
 * continue to the same place once the reader decides.
 */
let destination: string | null = null;

export function navigationDestination(): string | null {
  return destination;
}

/** Push from the shell, giving pages with unsaved work the chance to ask first. */
export function pushWithIntent(router: { push: (href: string) => void }, href: string): void {
  destination = href;
  try {
    guardedPush(router, href);
  } finally {
    destination = null;
  }
}
