import { safeLabel } from "@/features/ai/sanitize-core";

/**
 * The folder tree's pure rules — client-safe by construction.
 *
 * The manager resolves breadcrumbs and offers "Move to…" in the browser, and
 * the route handler enforces the same rules on write. Both sides therefore need
 * one implementation, so this file has no database, no `server-only`, and no
 * Node built-ins: it only rearranges plain node data.
 *
 * The tree is virtual. Bucket keys stay flat, so nothing here ever touches an
 * object key — a move is a `parentId` write and nothing else.
 */

/** One folder as the tree sees it. Kept minimal so a listing can project it. */
export type FolderNode = {
  id: string;
  name: string;
  parentId: string | null;
};

/** How deep the tree may go. Ten levels is far past any study-material layout. */
export const FOLDER_DEPTH_MAX = 10;

/** Names are short: a breadcrumb of long names is unreadable on a phone. */
export const FOLDER_NAME_MAX = 80;

/** A sane ceiling per account, matching the 500-file quota. */
export const FOLDER_COUNT_MAX = 500;

/**
 * A display name a folder can hold: the shared character policy (the same one
 * every AI prompt boundary uses), no path separators, no dots-only names, and
 * a length cap. A folder existing without a name is not a useful state, so an
 * empty sanitised name becomes "New folder" rather than throwing.
 *
 * Deliberately does NOT depend on `keys-core.ts` (that module imports
 * `node:crypto` for content hashing, which would drag Node into the client
 * bundle).
 */
export function sanitiseFolderName(name: string): string {
  const cleaned = safeLabel(name ?? "", FOLDER_NAME_MAX)
    .replace(/[\\/:*?"<>|\r\n\t]/g, " ")
    .replace(/\.{2,}/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .trim()
    .slice(0, FOLDER_NAME_MAX);
  return cleaned.length > 0 ? cleaned : "New folder";
}

/** Names collide case-insensitively, so "Notes" and "notes" are one name. */
export function sameFolderName(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}

/**
 * The ancestor chain, root first, ending at the folder itself.
 *
 * Cycle-safe: a corrupt `parentId` loop (which the write rules prevent, but a
 * hand-edited row could still contain) stops instead of hanging the render.
 * An unknown or null id yields an empty path — the caller shows the root.
 */
export function resolvePath(nodes: readonly FolderNode[], folderId: string | null): FolderNode[] {
  if (!folderId) return [];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const chain: FolderNode[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }
  return chain.reverse();
}

/** The folder itself plus its ancestors — the count a "Move to…" ladder shows. */
export function depthOf(nodes: readonly FolderNode[], folderId: string | null): number {
  return resolvePath(nodes, folderId).length;
}

/** Every id in the subtree under `folderId`, `folderId` included. */
export function descendantIds(nodes: readonly FolderNode[], folderId: string): Set<string> {
  const childrenOf = new Map<string | null, FolderNode[]>();
  for (const node of nodes) {
    const key = node.parentId;
    const list = childrenOf.get(key);
    if (list) list.push(node);
    else childrenOf.set(key, [node]);
  }
  const collected = new Set<string>();
  const queue = [folderId];
  while (queue.length > 0) {
    const id = queue.pop();
    if (id === undefined || collected.has(id)) continue;
    collected.add(id);
    for (const child of childrenOf.get(id) ?? []) queue.push(child.id);
  }
  return collected;
}

/** Why a move is refused. `null` means it is allowed. */
export type MoveRefusal = "INTO_ITSELF" | "INTO_DESCENDANT" | "TOO_DEEP" | "SAME_PLACE";

/**
 * Can `folderId` be re-parented under `newParentId`?
 *
 * The two pathological moves are refused here rather than discovered later as
 * an orphaned ring: a folder cannot become its own parent, and it cannot be
 * dropped inside its own subtree (which would detach that whole branch from
 * the root and make it invisible). Depth is checked against the moved
 * subtree's height, so dragging a two-level branch into level 9 is refused
 * rather than creating level 11.
 */
export function canMoveFolder(
  nodes: readonly FolderNode[],
  folderId: string,
  newParentId: string | null,
): MoveRefusal | null {
  const folder = nodes.find((node) => node.id === folderId);
  if (!folder) return "INTO_ITSELF";
  if (folder.parentId === newParentId) return "SAME_PLACE";
  if (newParentId === folderId) return "INTO_ITSELF";
  if (newParentId && descendantIds(nodes, folderId).has(newParentId)) return "INTO_DESCENDANT";

  const targetDepth = depthOf(nodes, newParentId);
  const subtreeHeight = heightOf(nodes, folderId);
  if (targetDepth + subtreeHeight > FOLDER_DEPTH_MAX) return "TOO_DEEP";
  return null;
}

/** Levels in the subtree rooted at `folderId` (a leaf is 1). */
export function heightOf(nodes: readonly FolderNode[], folderId: string): number {
  const byParent = new Map<string | null, FolderNode[]>();
  for (const node of nodes) {
    const list = byParent.get(node.parentId);
    if (list) list.push(node);
    else byParent.set(node.parentId, [node]);
  }
  let height = 0;
  let level: string[] = [folderId];
  const seen = new Set<string>();
  while (level.length > 0 && height < FOLDER_DEPTH_MAX + 1) {
    height += 1;
    const next: string[] = [];
    for (const id of level) {
      if (seen.has(id)) continue;
      seen.add(id);
      for (const child of byParent.get(id) ?? []) next.push(child.id);
    }
    level = next;
  }
  return height;
}

/**
 * A free name at a level: `Notes`, then `Notes (2)`, `Notes (3)`…
 *
 * A collision is never an error the user has to fix — creating "Notes" beside
 * "Notes" is an ordinary thing to do, and the partial unique indexes would
 * otherwise answer with a 500.
 */
export function freeFolderName(takenNames: readonly string[], desired: string): string {
  const base = sanitiseFolderName(desired);
  if (!takenNames.some((name) => sameFolderName(name, base))) return base;
  for (let suffix = 2; suffix < 1000; suffix += 1) {
    const candidate = `${base} (${suffix})`.slice(0, FOLDER_NAME_MAX);
    if (!takenNames.some((name) => sameFolderName(name, candidate))) return candidate;
  }
  return `${base} (${Date.now().toString(36)})`.slice(0, FOLDER_NAME_MAX);
}

/** A refusal as a sentence the UI can show without translating codes. */
export const MOVE_REFUSAL_TEXT: Record<MoveRefusal, string> = {
  INTO_ITSELF: "A folder cannot move into itself.",
  INTO_DESCENDANT: "That folder is inside this one, so it cannot be its parent.",
  TOO_DEEP: `Folders can nest ${FOLDER_DEPTH_MAX} levels deep.`,
  SAME_PLACE: "That folder is already in there.",
};

/** Add each live group to its ancestors once. Direct counts describe one level. */
export function folderTotals(
  tree: readonly FolderNode[],
  groups: readonly { folderId: string | null; files: number; bytes: number }[],
) {
  const totals = tree.map((node) => ({
    ...node,
    fileCount: 0,
    folderCount: 0,
    totalFiles: 0,
    totalBytes: 0,
  }));
  const byId = new Map(totals.map((node) => [node.id, node]));
  for (const node of totals) {
    const parent = node.parentId && byId.get(node.parentId);
    if (parent) parent.folderCount++;
  }
  for (const { folderId, files, bytes } of groups) {
    let node = folderId ? byId.get(folderId) : undefined;
    if (node) node.fileCount += files;
    const seen = new Set<string>();
    while (node && !seen.has(node.id)) {
      seen.add(node.id);
      node.totalFiles += files;
      node.totalBytes += bytes;
      node = node.parentId ? byId.get(node.parentId) : undefined;
    }
  }
  return totals;
}
