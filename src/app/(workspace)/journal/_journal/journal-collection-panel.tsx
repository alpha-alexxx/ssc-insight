import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { collectionContentSchema, type JournalCollection } from "@/features/journal/core";
import {
  COLLECTION_COLORS as COLORS,
  COLLECTION_COLOR_NAMES as COLOR_NAMES,
} from "./journal-collection-colors";
import { useJournal } from "./use-journal-workspace";
import { Tool } from "./journal-controls";

/**
 * Collection switcher and editor for the Journal dialog host.
 *
 * The active collection is switched immediately; renaming, recoloring, and
 * archiving stay staged until the user explicitly saves.
 */
export function CollectionPanel() {
  const { book, books, date, saveBook, show, select, panel, view, busy } = useJournal();
  const [editing, edit] = useState<JournalCollection | null>(
    panel === "create"
      ? { id: `book-${books.length}`, name: "", color: COLORS[1], archived: false, builtIn: false }
      : null,
  );
  if (!editing)
    return (
      <div className="stack">
        {books.map((item) => (
          <div key={item.id} className="book-row">
            <button
              className="book-link"
              onClick={() => select(date, item.id, item.archived ? "today" : view)}
            >
              <i className="dot" style={{ backgroundColor: item.color }} />
              {item.name}
              {book.id === item.id && <Icon name="check" />}
              {item.archived && <small>Archived</small>}
            </button>
            <Tool icon="edit" label={`Edit ${item.name}`} onClick={() => edit(item)} />
            {item.id !== "personal" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => saveBook({ ...item, archived: !item.archived })}
              >
                {item.archived ? "Restore" : "Archive"}
              </Button>
            )}
          </div>
        ))}
        <Button onClick={() => show("create")}>New collection</Button>
      </div>
    );
  const validation = collectionContentSchema.safeParse({
    name: editing.name,
    color: editing.color,
  });
  const duplicate = books.some(
    (item) =>
      item.id !== editing.id && item.name.toLowerCase() === editing.name.trim().toLowerCase(),
  );
  return (
    <div className="stack">
      <Input
        label="Collection name"
        value={editing.name}
        maxLength={60}
        error={duplicate ? "Choose a different name." : undefined}
        onChange={(event) => edit({ ...editing, name: event.target.value })}
      />
      <div className="swatches">
        {COLORS.map((color) => (
          <button
            key={color}
            style={{ background: color }}
            aria-label={COLOR_NAMES[color]}
            aria-pressed={color === editing.color}
            onClick={() => edit({ ...editing, color })}
          >
            {color === editing.color && <Icon name="check" />}
          </button>
        ))}
      </div>
      <Button
        disabled={busy || duplicate || !validation.success}
        onClick={() => {
          if (validation.success) {
            void saveBook({ ...editing, ...validation.data }).then((success) => {
              if (success) edit(null);
            });
          }
        }}
      >
        Save collection
      </Button>
    </div>
  );
}
