/**
 * The selection rules of the file manager, as pure functions.
 *
 * Selection is the one piece of the manager that is easy to get subtly wrong:
 * a card click that opens instead of toggling once something is selected, a
 * "select all" that promises more seats than the picker allows, a right-click
 * that throws away a multi-file selection the user was about to move. Keeping
 * the rules here — free of React, of the query and of the DOM — is what lets
 * them be tested once and shared by the grid, the list and the context menu.
 *
 * Every function returns a NEW array and keeps the caller's order: the order a
 * bulk action iterates is the order the user picked, which is what makes a
 * staggered delete animation read as one action.
 */

/** Add or remove one id. `limit` is a seat cap; a pick that would exceed it is
 * refused rather than silently dropped from the middle of the list. */
export function toggleId(
  selected: readonly string[],
  id: string,
  limit?: number,
): string[] {
  if (selected.includes(id)) return selected.filter((each) => each !== id);
  if (limit !== undefined && selected.length >= limit) return [...selected];
  return [...selected, id];
}

/** A lone selection — what a right-click on an unselected row starts from. */
export function selectOnly(id: string): string[] {
  return [id];
}

/**
 * What a right-click means.
 *
 * Inside an existing selection it keeps the selection, because the verbs in the
 * menu (move, delete, share) then act on everything the user had chosen.
 * Outside it, the clicked row becomes the selection — no file manager acts on
 * one row while another is highlighted.
 */
export function applyContextSelection(
  selected: readonly string[],
  id: string,
): string[] {
  return selected.includes(id) ? [...selected] : [id];
}

/** Every visible id, capped by the caller's seat limit. */
export function selectMany(ids: readonly string[], limit?: number): string[] {
  const unique = [...new Set(ids)];
  return limit === undefined ? unique : unique.slice(0, Math.max(0, limit));
}

/**
 * The select-all checkbox: all visible rows when any are missing, nothing when
 * all are already chosen. Re-clicking a full selection clears it, which is the
 * toggle every file manager ships.
 */
export function toggleAll(
  selected: readonly string[],
  ids: readonly string[],
  limit?: number,
): string[] {
  return isAllSelected(selected, ids) ? [] : selectMany(ids, limit);
}

export function isAllSelected(
  selected: readonly string[],
  ids: readonly string[],
): boolean {
  return ids.length > 0 && ids.every((id) => selected.includes(id));
}

/** Some but not all: the checkbox's `indeterminate` state. */
export function isSomeSelected(
  selected: readonly string[],
  ids: readonly string[],
): boolean {
  return ids.some((id) => selected.includes(id)) && !isAllSelected(selected, ids);
}

/** Drop ids that are no longer in the listing (deleted, or filtered away). */
export function pruneSelection(
  selected: readonly string[],
  ids: readonly string[],
): string[] {
  const live = new Set(ids);
  return selected.filter((id) => live.has(id));
}
