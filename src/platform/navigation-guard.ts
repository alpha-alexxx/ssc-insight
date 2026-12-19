/** Synchronous cancellation hook for unsaved private drafts and command navigation. */
export function allowWorkspaceNavigation(): boolean {
  return (
    typeof window === "undefined" ||
    window.dispatchEvent(new Event("ssc:before-navigation", { cancelable: true }))
  );
}

export function guardedPush(router: { push: (href: string) => void }, href: string): void {
  if (allowWorkspaceNavigation()) router.push(href);
}
