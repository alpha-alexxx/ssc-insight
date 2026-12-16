import type { ReactNode, CSSProperties } from "react";
import { useState, useId } from "react";
import { Button } from "@/components/button";
import { PlainIcon as Icon, type IconName } from "@/components/icon";
import { MOODS, emptyJournalFilters } from "@/lib/journal/core";
import { calendarWeekdayShort, monthDate, shortDate, weekdayDate } from "@/lib/format";
import { shiftDay, shiftMonth, week } from "@/lib/journal/dates";
import { Face, Landscape } from "./artwork";
import { useJournal } from "./use-studio";
import { Entries } from "./trail";
import { JournalWriting } from "./writing";
export function Tool({
  icon,
  label,
  onClick,
  disabled,
  children,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Button
      size={children ? "sm" : "icon"}
      variant="ghost"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
    >
      <Icon name={icon} size={16} />
      {children}
    </Button>
  );
}

export function Heading({
  icon,
  children,
  action,
}: {
  icon: IconName;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="section-head">
      <h2>
        <Icon name={icon} size={17} />
        {children}
      </h2>
      {action}
    </div>
  );
}

export function Overview() {
  const { date, select, book, books, overview, show, go, setFilters, today, daily } = useJournal();
  const { selected, totals, recent } = overview.data!;
  const { mood, rating, energy } = daily.value;
  return (
    <div className="studio">
      <div className="page-title">
        <h1>My journal</h1>
        <Button
          className="write-action"
          icon={<Icon name={selected ? "notebookPen" : "plus"} />}
          size="lg"
          onClick={() => go("today")}
        >
          {selected ? "Continue writing" : "New entry"}
        </Button>
      </div>
      <div className="shelf studio-shelf">
        {books.map((item, index) =>
          item.archived ? null : (
            <button
              key={item.id}
              className="cover"
              style={{ "--paint": item.color } as CSSProperties}
              aria-pressed={item.id === book.id}
              onClick={() => select(date, item.id, "overview")}
            >
              <Landscape index={index} />
              <span className="cover-icon">
                <Icon name={(["sprout", "bookOpen", "wind"] as const)[index % 3]} size={19} />
              </span>
              <span className="cover-caption">
                <b>{item.name}</b>
                <small>
                  {totals[item.id] ?? 0} {totals[item.id] === 1 ? "entry" : "entries"}
                </small>
              </span>
            </button>
          ),
        )}
        <button className="add-book" onClick={() => show("create")}>
          <Icon name="plus" size={23} />
          New collection
        </button>
      </div>
      <div className="columns">
        <div className="stack">
          <section className="paper studio-page">
            <Heading
              icon="calendar"
              action={
                <Tool icon="calendarPlus" label="Choose date" onClick={() => show("calendar")} />
              }
            >
              {weekdayDate(date)}
            </Heading>
            <Week />
            <button className="resume" onClick={() => select(date)}>
              <span>
                <small>
                  <i className="dot" style={{ backgroundColor: book.color }} />
                  {book.name}
                </small>
                <strong>
                  {selected ? selected.title.trim() || "Untitled entry" : "Start a new page"}
                </strong>
              </span>
              <Icon name="arrowRight" size={22} />
            </button>
          </section>
          <section className="paper recent">
            <Heading
              icon="clock"
              action={
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFilters({ ...emptyJournalFilters, collectionId: book.id });
                    go("timeline");
                  }}
                >
                  View all <Icon name="arrowUpRight" size={14} />
                </Button>
              }
            >
              Recent entries
            </Heading>
            <Entries rows={recent} />
          </section>
        </div>
        <div className="stack">
          <button className="paper mood-summary" onClick={() => show("checkin")}>
            <Face mood={mood} size={56} />
            <span>
              <small>{date === today ? "Today’s mood" : shortDate(date)}</small>
              <b>{MOODS.find((item) => item.id === mood)?.label ?? "Check in"}</b>
            </span>
            <span className="mood-note">
              {energy ? energy[0].toUpperCase() + energy.slice(1) + " energy" : "Add energy"}
              <small>{rating !== null ? "Day rating · " + rating + "/10" : "Rate your day"}</small>
            </span>
            <Icon name="chevronRight" size={15} />
          </button>
          <Prompts />
          <Calendar />
        </div>
      </div>
    </div>
  );
}
function Week() {
  const { date, counts, select, today } = useJournal();
  return (
    <section className="week-row">
      <div className="seven">
        {week(date).map((day) => (
          <button
            key={day}
            disabled={day > today}
            aria-label={weekdayDate(day) + ", " + (counts.get(day) ?? 0) + " entries"}
            aria-pressed={day === date}
            className={counts.has(day) ? "written" : ""}
            onClick={() => select(day)}
          >
            <strong>{Number(day.slice(-2))}</strong>
            <small>{calendarWeekdayShort(day)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}
export function Calendar() {
  const { date, select, counts, month, setMonth, today, activity } = useJournal();
  const days = Array.from(
    { length: new Date(shiftDay(shiftMonth(month, 1), -1)).getUTCDate() },
    (_, index) => shiftDay(month, index),
  );
  const [hover, report] = useState("");
  const count = days.filter((day) => counts.has(day)).length;
  return (
    <section className="paper calendar">
      <div className="section-head">
        <div className="month-controls">
          <Tool
            icon="chevronLeft"
            label="Previous month"
            onClick={() => setMonth(shiftMonth(month, -1))}
          />
          <b>{monthDate(month)}</b>
          <Tool
            icon="chevronRight"
            label="Next month"
            disabled={shiftMonth(month, 1) > today}
            onClick={() => setMonth(shiftMonth(month, 1))}
          />
        </div>
      </div>
      <div className="dates" onMouseLeave={() => report("")}>
        {week(month).map((day) => (
          <small key={day}>{calendarWeekdayShort(day)}</small>
        ))}
        {days.map((day, index) => {
          const total = counts.get(day) ?? 0;
          const label = `${shortDate(day)} · ${total} ${total === 1 ? "entry" : "entries"}`;
          return (
            <button
              key={day}
              className={index === 0 ? "first-day" : ""}
              style={{ "--offset": week(month).indexOf(month) + 1 } as CSSProperties}
              data-count={Math.min(total, 2)}
              disabled={day > today}
              aria-label={label}
              aria-pressed={day === date}
              title={label}
              onFocus={() => report(label)}
              onBlur={() => report("")}
              onMouseEnter={() => report(label)}
              onClick={() => select(day)}
            >
              <span>{index + 1}</span>
            </button>
          );
        })}
      </div>

      <div className="calendar-caption">
        {activity.isError ? (
          <Button variant="ghost" onClick={() => void activity.refetch()}>
            Retry activity
          </Button>
        ) : (
          <small>
            {activity.isPending
              ? "Loading activity…"
              : hover || count + " writing " + (count === 1 ? "day" : "days")}
          </small>
        )}
        <Button variant="ghost" size="sm" onClick={() => select(today)}>
          Today
        </Button>
      </div>
    </section>
  );
}

export function Prompts() {
  const { prompts, pickPrompt, refresh, locked } = useJournal();
  return (
    <section className="paper prompts one-prompt">
      <Heading
        icon="notebookPen"
        action={<Tool icon="refresh" label="Refresh prompts" onClick={refresh} />}
      >
        Writing prompt
      </Heading>
      <div className="prompts-grid">
        {prompts.isError ? (
          <Button onClick={() => void prompts.refetch()}>Retry prompt</Button>
        ) : prompts.isPending ? (
          <small>Loading question…</small>
        ) : (
          prompts.data.map((prompt) => (
            <button key={prompt.intentId} disabled={locked} onClick={() => pickPrompt(prompt)}>
              {prompt.text}
              <Icon name="arrowUpRight" size={14} />
            </button>
          ))
        )}
      </div>
    </section>
  );
}
export function SaveButton() {
  const { save, status } = useJournal();
  const label = {
    saved: "Saved",
    saving: "Saving…",
    unsaved: "Save now",
    conflict: "Resolve conflict",
    error: "Retry save",
  }[status];
  return (
    <Button
      size="sm"
      variant={status === "saved" ? "ghost" : "secondary"}
      disabled={["saving", "saved"].includes(status)}
      aria-label={label}
      onClick={() => void save()}
      icon={
        <Icon
          name={status === "saved" ? "check" : status === "saving" ? "loading" : "save"}
          size={14}
        />
      }
    >
      <span role="status">{label}</span>
    </Button>
  );
}

function wordCount(content: { thoughts: string; answer: string }) {
  return (content.thoughts + " " + content.answer).trim().split(/\s+/).filter(Boolean).length;
}
export function Writer() {
  const { writing, date, book, focused, focus, show, select, daily, today, locked, day } =
    useJournal();
  const { title, thoughts, tags, prompt } = writing.value;
  return (
    <article className="writer paper" style={{ "--ink": book.color } as CSSProperties}>
      <Binding />
      <div className="writer-head">
        <Tool icon="chevronLeft" label="Previous day" onClick={() => select(shiftDay(date, -1))} />
        <button
          aria-label={weekdayDate(date)}
          className="dateline"
          onClick={() => show("calendar")}
        >
          <span>{weekdayDate(date)}</span>
          <small title={weekdayDate(date)}>{shortDate(date)}</small>
        </button>
        <Tool
          icon="chevronRight"
          label="Next day"
          disabled={date === today}
          onClick={() => select(shiftDay(date, 1))}
        />
        <div className="ml-auto flex items-center">
          <SaveButton />
          <Tool
            icon={focused ? "minimize" : "maximize"}
            label={focused ? "Exit focus" : "Focus mode"}
            onClick={() => focus(!focused)}
          />
        </div>
      </div>
      {locked && (
        <p className="subtle">
          {day.data?.trashed
            ? "This entry is in Trash. Restore it to continue writing."
            : "Archived collection · Read only"}
        </p>
      )}
      <input
        className="page-name"
        aria-label="Entry title"
        disabled={locked}
        maxLength={120}
        placeholder="Give this page a title…"
        value={title ?? ""}
        onChange={(event) => writing.update({ title: event.target.value })}
      />
      <div className="markdown">
        <JournalWriting
          key={`${date}-${book.id}`}
          value={thoughts}
          onChange={(value) => writing.update({ thoughts: value })}
          disabled={locked}
        />
      </div>
      {(prompt || writing.value.answer.trim()) && (
        <button className="answered" onClick={() => show("answer")}>
          <Icon name="quote" />
          {prompt?.text ?? "Your reflection"}
          <Icon name="edit" />
        </button>
      )}
      <footer className="writer-foot">
        <Tool
          label="Undo"
          icon="undo"
          disabled={!writing.undo.length || locked}
          onClick={() => writing.revert()}
        />
        <button disabled={locked} onClick={() => show("tags")}>
          <Icon name="plus" size={14} />
          {tags?.length ? tags.map((tag) => `#${tag}`).join(" ") : "Tags"}
        </button>
        <button disabled={locked} onClick={() => show("templates")}>
          <Icon name="layoutTemplate" size={15} />
          Templates
        </button>
        <button disabled={locked} onClick={() => show("prompts")}>
          <Icon name="notebookPen" size={15} />
          Prompt
        </button>
        {!locked && (
          <button onClick={() => show("checkin")}>
            <Face mood={daily.value.mood} size={19} />
            Mood
          </button>
        )}
        <small className="ml-auto">{wordCount(writing.value)} words</small>
      </footer>
    </article>
  );
}
function Binding() {
  const unique = useId();
  return (
    <svg className="binding" aria-hidden="true" width="50" height="100%">
      <defs>
        <linearGradient id={unique + "metal"} x1="0%" y1="0%" x2="5%" y2="100%">
          <stop stopColor="var(--muted-foreground)" />
          <stop offset=".22" stopColor="var(--card)" />
          <stop offset=".48" stopColor="var(--muted-foreground)" />
          <stop offset="1" stopColor="var(--foreground)" />
        </linearGradient>
        <pattern
          id={unique + "loop"}
          width="100%"
          height="32"
          patternUnits="userSpaceOnUse"
          viewBox="0 0 50 32"
          preserveAspectRatio="none"
        >
          <circle cx="36" cy="17" r="6" fill="var(--border)" />
          <circle cx="36" cy="17" r="4.6" fill="var(--muted-foreground)" />
          <path
            d="M14 6C0 7 0 23 17 23L35 19"
            stroke="var(--foreground)"
            strokeWidth="5"
            opacity=".16"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M14 5C0 6 0 21 17 21L35 17"
            stroke={"url(#" + unique + "metal)"}
            strokeWidth="4.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M5 14Q8 21 17 19L34 15.8"
            stroke="var(--card)"
            opacity=".84"
            strokeWidth="1.1"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={"url(#" + unique + "loop)"} />
    </svg>
  );
}
