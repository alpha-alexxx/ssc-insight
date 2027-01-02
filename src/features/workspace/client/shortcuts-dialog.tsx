"use client";

import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  setCharacterShortcutsEnabled,
  useCharacterShortcutsEnabled,
} from "@/components/ui/hooks/use-keyboard-shortcuts";
import { Kbd } from "@/components/ui/kbd";
import { Switch } from "@/components/ui/switch";

const SHORTCUTS: { keys: string[][]; label: string; character: boolean }[] = [
  { keys: [["mod", "k"]], label: "Search the workspace", character: false },
  { keys: [["n"]], label: "Log a mock", character: true },
  { keys: [["g"], ["d"]], label: "Go to Dashboard", character: true },
  { keys: [["g"], ["h"]], label: "Go to Mock history", character: true },
  { keys: [["g"], ["c"]], label: "Go to Compare mocks", character: true },
  { keys: [["g"], ["s"]], label: "Go to Settings", character: true },
  { keys: [["/"]], label: "Focus the search field on this page", character: true },
  { keys: [["?"]], label: "Show this list", character: true },
];

/** The keyboard shortcuts, and the switch that turns the single-key ones off. */
export function ShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const enabled = useCharacterShortcutsEnabled();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription>
            They pause while you type or while a dialog is open.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-region pb-6">
          <Switch
            checked={enabled}
            onCheckedChange={setCharacterShortcutsEnabled}
            labelPosition="start"
            label="Single-key shortcuts"
            description="Turn these off if keys trigger by accident. Saved on this device."
          />
          <ul className="divide-y divide-border border-t border-border">
            {SHORTCUTS.map((shortcut) => {
              const off = shortcut.character && !enabled;
              return (
                <li
                  key={shortcut.label}
                  className="flex items-center justify-between gap-region py-2.5 text-sm"
                >
                  <span className={off ? "text-muted-foreground" : "text-foreground"}>
                    {shortcut.label}
                    {off ? <span className="sr-only"> (off)</span> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-attached">
                    {shortcut.keys.map((keys) => (
                      <Kbd key={keys.join("+")} keys={keys} size="sm" />
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
