import { useState } from "react";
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
import { COLORS, COLOR_NAMES, TEMPLATES } from "./model";
import {
  collectionContentSchema,
  journalContentSchema,
  type JournalCollection,
} from "@/lib/journal/core";
import { FACTORS, MOODS, type JournalCheckinContent } from "@/lib/journal/core";
import { longDate } from "@/lib/format";
import { Calendar, Prompts, Tool } from "./notebook";
import { Face } from "./artwork";
import { shiftDay } from "@/lib/journal/dates";
import { useJournal } from "./use-studio";
function Checkin() {
  const { daily, show, date } = useJournal();
  const { mood, rating, sleep, energy, factors, gratitude } = daily.value;
  return (
    <section className="checkin">
      <p className="subtle">{longDate(date)} · Shared across collections</p>
      <div className="faces" role="radiogroup" aria-label="Mood">
        {MOODS.map((item) => (
          <label key={item.id}>
            <input
              className="sr-only"
              type="radio"
              name="journal-mood"
              checked={mood === item.id}
              onChange={() => daily.update({ mood: item.id })}
            />
            <Face mood={item.id} />
            <small>{item.label}</small>
          </label>
        ))}
      </div>
      <label>
        Day rating{" "}
        <select
          value={rating ?? ""}
          onChange={(event) =>
            daily.update({ rating: event.target.value === "" ? null : Number(event.target.value) })
          }
        >
          <option value="">Unset</option>
          {Array.from({ length: 11 }, (_, index) => (
            <option value={index} key={index}>
              {index} / 10
            </option>
          ))}
        </select>
      </label>
      <label>
        Sleep{" "}
        <select
          value={sleep ?? ""}
          onChange={(event) =>
            daily.update({ sleep: event.target.value === "" ? null : Number(event.target.value) })
          }
        >
          <option value="">Unset</option>
          {Array.from({ length: 49 }, (_, index) => (
            <option value={index / 2} key={index}>
              {index / 2} h
            </option>
          ))}
        </select>
      </label>
      <label>
        Energy{" "}
        <select
          value={energy ?? ""}
          onChange={(event) =>
            daily.update({
              energy: (event.target.value || null) as JournalCheckinContent["energy"],
            })
          }
        >
          <option value="">Unset</option>
          <option value="low">Low</option>
          <option value="steady">Steady</option>
          <option value="high">High</option>
        </select>
      </label>

      <>
        <div className="chips">
          {FACTORS.map((item) => (
            <button
              key={item}
              aria-pressed={factors.includes(item)}
              onClick={() =>
                daily.update({
                  factors: factors.includes(item)
                    ? factors.filter((other) => other !== item)
                    : [...factors, item],
                })
              }
            >
              {item}
            </button>
          ))}
        </div>
        <Input
          label="Gratitude"
          placeholder="Something I appreciated…"
          value={gratitude}
          maxLength={140}
          onChange={(event) => daily.update({ gratitude: event.target.value })}
        />
        <div className="between">
          <Button
            size="sm"
            variant="ghost"
            disabled={!mood}
            onClick={() => daily.update({ mood: null })}
          >
            Clear mood
          </Button>
          <Button onClick={() => show(null)}>Done</Button>
        </div>
      </>
    </section>
  );
}
function Books() {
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
  const { letter, setLetter, seal: send, busy, today } = useJournal();
  const [confirm, setConfirm] = useState(false);
  function seal() {
    if (!confirm) {
      setConfirm(true);
      return;
    }
    void send();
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
          className="stationery"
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
          min={shiftDay(today, 1)}
          value={letter.opensOn}
          onChange={(event) => {
            setConfirm(false);
            setLetter({ ...letter, opensOn: event.target.value });
          }}
        />
      </label>
      {confirm && <p>Once sealed, the letter stays closed until its opening date.</p>}
      <Button disabled={busy || !letter.letter.trim() || letter.opensOn <= today} onClick={seal}>
        {confirm ? "Confirm seal" : "Seal letter"}
      </Button>
    </div>
  );
}

function Conflict() {
  const { writing, daily, entryConflict, other, problem, compare, show, resolve } = useJournal();
  if (!other)
    return problem ? (
      <>
        <p>{problem}</p>
        <Button onClick={() => void compare()}>Retry comparison</Button>
      </>
    ) : (
      <p role="status">Loading saved version…</p>
    );
  const current = entryConflict ? writing.value : daily.value;
  const saved = entryConflict ? other.entry : other.checkin;
  function display(value: typeof current | null | undefined) {
    if (!value) return "No saved content";
    return "thoughts" in value
      ? [value.title, value.thoughts, value.prompt?.text, value.answer, value.tags?.join(", ")]
          .filter(Boolean)
          .join("\n")
      : [
          value.mood,
          value.rating,
          value.sleep,
          value.energy,
          value.factors.join(", "),
          value.gratitude,
        ]
          .filter((item) => item != null)
          .join("\n");
  }
  return (
    <div className="stack">
      <p>
        Another device changed this {entryConflict ? "entry" : "check-in"}. Copy your draft before
        choosing a version.
      </p>
      <label>
        Saved version
        <textarea rows={4} readOnly value={display(saved)} />
      </label>
      <label>
        My draft
        <textarea
          rows={4}
          readOnly
          onFocus={(event) => event.target.select()}
          value={display(current)}
        />
      </label>
      <Button
        disabled={entryConflict && other.trashed}
        onClick={() => {
          resolve(true);
          show(null);
        }}
      >
        Replace saved version with my draft
      </Button>
      <Button
        variant="secondary"
        onClick={() => {
          resolve(false);
          show(null);
        }}
      >
        Discard draft and load saved version
      </Button>
    </div>
  );
}
export function Panels() {
  const { panel, show, opened, setOpened, writing, notice, locked, clearOther, busy } =
    useJournal();
  if (!panel) return null;
  const titles = {
    privacy: "Journal privacy",
    books: "Collections",
    create: "New collection",
    checkin: "Daily check-in",
    calendar: "Choose a date",
    templates: "Append a template",
    tags: "Entry tags",
    prompts: "Choose a prompt",
    answer: "Your reflection",
    letter: opened.title,
    compose: "Write a letter",
    resolve: "Review a conflict",
  };
  const fields = {
    privacy: (
      <p>
        Entries are encrypted on the server using keys held by SSC Insight. Journal text stays out
        of workspace search, coaching and AI. Journal backups require a separate opt-in. Keep
        exported files private.
      </p>
    ),
    books: <Books />,
    create: <Books />,
    tags: <Tags />,
    checkin: <Checkin />,
    calendar: <Calendar />,
    prompts: <Prompts />,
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
          {writing.value.prompt?.text ?? "Your answer"}
          <textarea
            aria-label="Prompt answer"
            rows={7}
            disabled={locked}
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
    letter: <p className="stationery whitespace-pre-wrap">{opened.letter}</p>,
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) {
          show(null);
          clearOther();
          setOpened({ title: "", letter: "" });
        }
      }}
    >
      <DialogContent key={panel}>
        <DialogHeader>
          <DialogTitle>{titles[panel]}</DialogTitle>
          <DialogDescription className="sr-only">Journal</DialogDescription>
        </DialogHeader>
        <DialogBody>
          <div className="journal-panel">
            {notice && <p role="alert">{notice}</p>}
            {fields[panel]}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
