import { useState, type ReactNode } from "react";
import { Button } from "@/components/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/dialog";
import { PlainIcon as Icon } from "@/components/icon";
import { Input } from "@/components/input";
import { COLORS, COLOR_NAMES, TEMPLATES } from "@/app/(workspace)/journal/_journal/new/model";
import {
  collectionContentSchema,
  journalContentSchema,
  type JournalCollection,
} from "@/lib/journal/core";
import { Calendar, Prompts, Recent, Tool } from "./widgets";
import { Checkin } from "./desks";
import { shiftDay, TODAY } from "./sample";
import { useJournal } from "./workspace";

function Books() {
  const { book, books, date, saveBook, show, select, panel } = useJournal();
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
            <button className="book-link" onClick={() => select(date, item.id)}>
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
        disabled={duplicate || !validation.success}
        onClick={() => {
          if (validation.success) {
            void saveBook({ ...editing, ...validation.data });
            edit(null);
          }
        }}
      >
        Save collection
      </Button>
    </div>
  );
}

function Tags() {
  const { writing, show } = useJournal();
  const [text, setText] = useState(writing.value.tags?.join(", ") ?? "");
  const tags = text
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const valid = journalContentSchema.shape.tags.safeParse(tags).success;
  return (
    <div className="stack">
      <Input
        label="Separate tags with commas"
        value={text}
        error={valid ? undefined : "Use up to six unique tags of 24 characters each."}
        onChange={(event) => setText(event.target.value)}
      />
      <Button
        disabled={!valid}
        onClick={() => {
          writing.update({ tags });
          show(null);
        }}
      >
        Apply tags
      </Button>
    </div>
  );
}

function Compose() {
  const { letter, setLetter, store, show } = useJournal();
  const [confirm, setConfirm] = useState(false);
  function seal() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    store.letters.seal(letter.title.trim(), letter.letter, letter.opensOn);
    setLetter({ title: "", letter: "", opensOn: shiftDay(TODAY, 30) });
    show(null);
  }
  return (
    <div className="stack">
      <Input
        label="Title"
        value={letter.title}
        maxLength={80}
        onChange={(event) => {
          setConfirm(false);
          setLetter({ ...letter, title: event.target.value });
        }}
      />
      <label>
        Letter
        <textarea
          value={letter.letter}
          placeholder="Dear future me…"
          rows={7}
          maxLength={10000}
          onChange={(event) => {
            setConfirm(false);
            setLetter({ ...letter, letter: event.target.value });
          }}
        />
      </label>
      <label>
        Open on
        <input
          className="date-field"
          type="date"
          min={shiftDay(TODAY, 1)}
          value={letter.opensOn}
          onChange={(event) => {
            setConfirm(false);
            setLetter({ ...letter, opensOn: event.target.value });
          }}
        />
      </label>
      {confirm && (
        <p>
          Once sealed, the letter stays closed until its opening date. Reloading this offline
          preview clears all sample changes.
        </p>
      )}
      <Button disabled={!letter.letter.trim() || letter.opensOn <= TODAY} onClick={seal}>
        {confirm ? "Confirm seal" : "Seal letter"}
      </Button>
    </div>
  );
}

function Conflict() {
  const { writing, resolve, store, book, date } = useJournal();
  const saved = store.entries.find(
    (entry) => entry.date === date && entry.collectionId === book.id,
  );
  return (
    <div className="stack">
      <p>
        Another device saved a newer version. Select the draft to copy it before choosing which
        version to keep.
      </p>
      <label>
        Saved version
        <textarea rows={4} readOnly value={`${saved?.title}\n${saved?.thoughts}`} />
      </label>
      <label>
        My draft
        <textarea
          rows={4}
          readOnly
          onFocus={(event) => event.target.select()}
          value={`${writing.value.title}\n${writing.value.thoughts}\n${writing.value.answer}`}
        />
      </label>
      <Button onClick={() => resolve(true)}>Replace saved version with my draft</Button>
      <Button variant="secondary" onClick={() => resolve(false)}>
        Discard draft and load saved version
      </Button>
    </div>
  );
}

export function Panels({ review, sidebar }: { review: ReactNode; sidebar: ReactNode }) {
  const { panel, show, opened, writing, book, notice } = useJournal();
  if (!panel) return null;
  const titles = {
    books: "Collections",
    create: "New collection",
    checkin: "Daily check-in",
    calendar: "Choose a date",
    templates: "Append a template",
    tags: "Entry tags",
    prompts: "Choose a prompt",
    answer: "Your reflection",
    tools: "Journal tools",
    recent: "Recent entries",
    letter: opened.title,
    compose: "Write a letter",
    resolve: "Review a conflict",
    review: "Compare designs",
    sidebar: "Workspace",
    reset: "Reset sample journal?",
    outside: "Journal preview",
  };
  const fields = {
    books: <Books />,
    create: <Books />,
    tags: <Tags />,
    checkin: <Checkin />,
    calendar: <Calendar />,
    prompts: <Prompts />,
    recent: <Recent />,
    tools: (
      <div className="stack">
        <Checkin compact />
        <Prompts single />
        <Calendar />
        <Recent />
      </div>
    ),
    templates: (
      <div className="stack">
        {TEMPLATES.map((template) => (
          <button
            className="template"
            key={template.name}
            disabled={writing.value.thoughts.length + template.body.length + 2 > 20000}
            onClick={() => {
              writing.update({
                thoughts: [writing.value.thoughts, template.body].filter(Boolean).join("\n\n"),
              });
              show(null);
            }}
          >
            <b>{template.name}</b>
            <small>{template.description}</small>
          </button>
        ))}
      </div>
    ),
    answer: (
      <div className="stack">
        <label>
          {writing.value.prompt?.text}
          <textarea
            aria-label="Prompt answer"
            rows={7}
            disabled={book.archived}
            value={writing.value.answer}
            maxLength={4000}
            onChange={(event) => writing.update({ answer: event.target.value })}
          />
        </label>
        <Button onClick={() => show(null)}>Done</Button>
      </div>
    ),
    resolve: <Conflict />,
    compose: <Compose />,
    letter: <p className="whitespace-pre-wrap leading-7">{opened.letter}</p>,
    sidebar,
    review,
    reset: review,
    outside: (
      <p>
        This offline review includes the Journal only. The other workspace links and account actions
        are inactive.
      </p>
    ),
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) show(null);
      }}
    >
      <DialogContent key={panel === "reset" ? "review" : panel}>
        <DialogHeader>
          <DialogTitle>{titles[panel]}</DialogTitle>
          <DialogDescription className="sr-only">In-memory sample workspace</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="journal-panel">
            {notice && (
              <p role="status" className="mb-3">
                {notice}
              </p>
            )}
            {fields[panel]}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
