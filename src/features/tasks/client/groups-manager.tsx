"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PlainIcon } from "@/components/ui/icon";
import { groupColor } from "@/features/tasks/client/group-color";
import { TRASH_RETENTION_DAYS } from "@/features/recovery/retention";
import type { GroupWithCount } from "@/features/tasks/client/types";

/**
 * Create, rename, reorder, and remove groups in one dialog. Each row carries
 * its stable chip color and its live open/done counts.
 *
 * Reorder persists through TodoGroup.orderIndex (one PATCH per swapped pair),
 * so the board, the day list, and the rail all follow the same order.
 *
 * Removing a group is a move to Trash, not a delete: the group holds its name
 * for 15 days (that is what makes restoring it conflict-free), its tasks keep
 * their membership, and in the meantime they read as Ungrouped because the
 * group list only shows live groups. The copy says all of that before the
 * action.
 *
 * Hairline rebuild: the overlay is the house Dialog; fields are the Hairline
 * Input.
 */
export type ManagedGroup = GroupWithCount & { open: number; done: number };

export function GroupsManagerDialog({
  open,
  onOpenChange,
  groups,
  busy,
  onCreate,
  onRename,
  onMove,
  onDelete,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Persisted roster order — the display order here IS the stored order. */
  groups: ManagedGroup[];
  busy: boolean;
  onCreate: (name: string) => Promise<boolean>;
  onRename: (id: string, name: string) => Promise<boolean>;
  /** Swap the group one slot up (-1) or down (1) in the persisted order. */
  onMove: (id: string, direction: 1 | -1) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
}) {
  const [name, setName] = useState("");
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function create() {
    const value = name.trim();
    if (!value) return;
    setError("");
    const ok = await onCreate(value);
    if (ok) setName("");
    else setError("Could not create the group. The name may already exist.");
  }

  async function rename(id: string) {
    const value = renameValue.trim();
    if (!value) return;
    setError("");
    const ok = await onRename(id, value);
    if (ok) setRenaming(null);
    else setError("Could not rename. The name may already exist.");
  }

  async function remove(id: string) {
    setError("");
    const ok = await onDelete(id);
    if (ok) setConfirmingDelete(null);
    else setError("Could not remove the group. Try again.");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) {
          onOpenChange(false);
          setRenaming(null);
          setConfirmingDelete(null);
          setError("");
        }
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>Groups</DialogTitle>
          <DialogDescription>
            Organize tasks by subject or project. Reorder with the arrows; removing a group keeps
            its tasks under Ungrouped.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void create();
            }}
          >
            <Input
              aria-label="New group name"
              placeholder="New group, e.g. Maths revision"
              value={name}
              maxLength={80}
              required
              className="flex-1"
              onChange={(e) => setName(e.target.value)}
              disabled={busy}
            />
            <Button type="submit" disabled={busy || !name.trim()}>
              Create
            </Button>
          </form>
          {error && (
            <p role="alert" className="text-xs text-destructive">
              {error}
            </p>
          )}
          {/* The body is the dialog's one scroll region, so the list no longer
          scrolls inside it. */}
          <div className="space-y-1 border-t border-border pt-3">
            {groups.length === 0 && (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No groups yet. Create one above, or from any task&apos;s editor.
              </p>
            )}
            {groups.map((group, index) =>
              renaming === group.id ? (
                <div key={group.id} className="flex gap-2 py-1">
                  <Input
                    aria-label={`Rename ${group.name}`}
                    value={renameValue}
                    maxLength={80}
                    autoFocus
                    className="flex-1"
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void rename(group.id);
                      }
                    }}
                    disabled={busy}
                  />
                  <Button
                    size="sm"
                    disabled={busy || !renameValue.trim()}
                    onClick={() => void rename(group.id)}
                  >
                    Save
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => setRenaming(null)}>
                    Cancel
                  </Button>
                </div>
              ) : (
                <div key={group.id} className="flex items-center gap-2 py-1.5">
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: groupColor(group.name) }}
                  />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">
                    {group.name}
                  </span>
                  <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                    {group.open} open · {group.done} done
                  </span>
                  <div className="flex shrink-0 items-center">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${group.name} up`}
                      disabled={busy || index === 0}
                      onClick={() => void onMove(group.id, -1)}
                    >
                      <PlainIcon name="chevronDown" size={14} className="rotate-180" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Move ${group.name} down`}
                      disabled={busy || index === groups.length - 1}
                      onClick={() => void onMove(group.id, 1)}
                    >
                      <PlainIcon name="chevronDown" size={14} />
                    </Button>
                  </div>
                  {confirmingDelete === group.id ? (
                    <>
                      <Button
                        variant="destructive"
                        size="sm"
                        disabled={busy}
                        onClick={() => void remove(group.id)}
                      >
                        Move to Trash
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => setConfirmingDelete(null)}>
                        Keep
                      </Button>
                      <p className="basis-full text-xs leading-relaxed text-muted-foreground">
                        Recoverable from Trash for {TRASH_RETENTION_DAYS} days; restoring it brings
                        its tasks back into the group. Until then they stay ungrouped and are never
                        deleted.
                      </p>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        onClick={() => {
                          setRenaming(group.id);
                          setRenameValue(group.name);
                        }}
                      >
                        Rename
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={busy}
                        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setConfirmingDelete(group.id)}
                      >
                        Remove
                      </Button>
                    </>
                  )}
                </div>
              ),
            )}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
