import { useState, type ReactNode, type CSSProperties } from "react";
import { PlainIcon as Icon, type IconName } from "@/components/icon";
import { Button } from "@/components/button";
import { MOODS } from "@/lib/journal/core";
import { calendarWeekdayShort, longDate, monthDate, shortDate, weekdayDate } from "@/lib/format";
import { Face, Landscape, Waves } from "./artwork";
import { shiftDay, shiftMonth, TODAY, week, type Entry } from "./sample";
import { useJournal } from "./workspace";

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

export function WriteAction() {
  const { writing, go } = useJournal();
  const resume = writing.queue.snapshot().version > 0 || writing.queue.snapshot().dirty;
  return (
    <Button
      className="write-action"
      icon={<Icon name={resume ? "notebookPen" : "plus"} />}
      size="lg"
      onClick={() => go("write")}
    >
      {resume ? "Continue writing" : "New entry"}
    </Button>
  );
}

export function Shelf({ studio = false }: { studio?: boolean }) {
  const { book, books, entries, date, select, show } = useJournal();
  return (
    <div className={`shelf ${studio ? "studio-shelf" : ""}`}>
      {books.map((item, index) =>
        item.archived ? null : (
          <button
            key={item.id}
            className="cover"
            style={{ "--paint": item.color } as CSSProperties}
            aria-pressed={item.id === book.id}
            onClick={() => select(date, item.id, studio ? "overview" : "write")}
          >
            <Landscape index={index} />
            <span className="cover-icon">
              <Icon name={(["sprout", "bookOpen", "wind"] as const)[index % 3]} size={19} />
            </span>
            <span className="cover-caption">
              <b>{item.name}</b>
              <small>
                {entries.filter((entry) => entry.collectionId === item.id).length} entries
              </small>
            </span>
          </button>
        ),
      )}
      {studio && (
        <button className="add-book" onClick={() => show("create")}>
          <Icon name="plus" size={23} />
          New collection
        </button>
      )}
    </div>
  );
}

export function EntryList({ rows }: { rows: Entry[] }) {
  const { select, books, store } = useJournal();
  const [revealed, reveal] = useState("");
  if (!rows.length) return <p className="empty">No entries here yet.</p>;
  return (
    <div className="entry-list">
      {rows.map((entry) => {
        const item = books.find((current) => current.id === entry.collectionId)!;
        const mood = MOODS.find(
          (option) =>
            option.id === store.checkins.find((checkin) => checkin.date === entry.date)?.mood,
        );
        const key = `${entry.date}:${item.id}`;
        const visible = revealed === key;
        return (
          <article key={key} className="entry-row">
            <button className="entry-link" onClick={() => select(entry.date, entry.collectionId)}>
              <small>
                <span className="dot" style={{ backgroundColor: item.color }} />
                {longDate(entry.date)} · {item.name}
              </small>
              <b>{entry.title?.trim() || "Untitled entry"}</b>
              {mood && (
                <span className="mood-label">
                  <Face mood={mood.id} size={15} />
                  {mood.label}
                </span>
              )}
            </button>
            <Tool
              icon={visible ? "eyeOff" : "eye"}
              label={visible ? "Hide excerpt" : "Reveal excerpt"}
              onClick={() => reveal(visible ? "" : key)}
            />
            {visible && (
              <p className="excerpt">
                {(entry.thoughts || entry.answer || "No written text.").slice(0, 160)}
                {(entry.thoughts || entry.answer).length > 160 && "…"}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function Recent({ perBook = false, limit = 4 }: { perBook?: boolean; limit?: number }) {
  const { entries, book, go, setFilters } = useJournal();
  const rows = perBook ? entries.filter((entry) => entry.collectionId === book.id) : entries;
  return (
    <section className="paper recent">
      <Heading
        icon="clock"
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setFilters({ text: "", tag: "", mood: "", collection: perBook ? book.id : "" });
              go("timeline");
            }}
          >
            View all <Icon name="arrowUpRight" size={14} />
          </Button>
        }
      >
        Recent entries
      </Heading>
      <EntryList rows={rows.slice(0, limit)} key={book.id} />
    </section>
  );
}

export function Week({ streak = false }: { streak?: boolean }) {
  const { date, counts, select, streak: length } = useJournal();
  const dates = week(streak ? TODAY : date);
  return (
    <section className={streak ? "paper streak" : "week-row"}>
      {streak && (
        <Heading
          icon="fire"
          action={
            <span className="subtle">
              {length} {length === 1 ? "day" : "days"}
            </span>
          }
        >
          Writing streak
        </Heading>
      )}
      <div className="seven">
        {dates.map((day) => (
          <button
            key={day}
            disabled={day > TODAY}
            aria-label={`${weekdayDate(day)}, ${counts.get(day) ?? 0} entries`}
            aria-pressed={!streak && day === date}
            className={counts.has(day) ? "written" : ""}
            onClick={() => select(day)}
          >
            {streak ? <Icon name="fire" size={20} /> : <strong>{Number(day.slice(-2))}</strong>}
            <small>{calendarWeekdayShort(day)}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

export function Calendar({ heatmap = false }: { heatmap?: boolean }) {
  const { date, select, counts, month, setMonth } = useJournal();
  const days = Array.from(
    { length: new Date(shiftDay(shiftMonth(month, 1), -1)).getUTCDate() },
    (_, index) => shiftDay(month, index),
  );
  const [hover, report] = useState("");
  const count = days.filter((day) => counts.has(day)).length;
  return (
    <section className={`paper calendar ${heatmap ? "heatmap" : ""}`}>
      <div className="section-head">
        {heatmap && (
          <h2>
            <Icon name="activity" />
            Writing activity
          </h2>
        )}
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
            disabled={shiftMonth(month, 1) > TODAY}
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
              disabled={day > TODAY}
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
        <small>{hover || `${count} writing ${count === 1 ? "day" : "days"}`}</small>
        {heatmap ? (
          <small className="legend">
            Less <i />
            <i />
            <i /> More
          </small>
        ) : (
          <Button variant="ghost" size="sm" onClick={() => select(TODAY)}>
            Today
          </Button>
        )}
      </div>
    </section>
  );
}

export function Prompts({ single = false }: { single?: boolean }) {
  const { prompts, pickPrompt, refresh, book } = useJournal();
  return (
    <section className={`paper prompts ${single ? "one-prompt" : ""}`}>
      <Heading
        icon="notebookPen"
        action={
          <Tool icon="refresh" label="Refresh prompts" onClick={refresh}>
            {!single && "Refresh"}
          </Tool>
        }
      >
        {single ? "Writing prompt" : "Writing prompts"}
      </Heading>
      <div className="prompts-grid">
        {prompts.slice(0, single ? 1 : 3).map((prompt) => (
          <button key={prompt.intentId} disabled={book.archived} onClick={() => pickPrompt(prompt)}>
            {prompt.text}
            <Icon name="arrowUpRight" size={14} />
          </button>
        ))}
      </div>
    </section>
  );
}

export function Pattern() {
  const { insights, go } = useJournal();
  const comparison = insights.factors[0];
  return (
    <button className="pattern" onClick={() => go("insights")}>
      <Waves />
      <span>
        <Icon name="chartLine" size={17} /> A pattern this month{" "}
        <Icon name="arrowUpRight" size={16} />
      </span>
      <strong>
        {comparison
          ? `You rated days with ${comparison.factor.toLowerCase()} ${comparison.taggedAverage.toFixed(1)}/10 on average, compared with ${comparison.untaggedAverage.toFixed(1)} on other days.`
          : "Rate your days and choose a few factors to see patterns here."}
      </strong>
      <small>{insights.ratedDays} rated days · Last 30 days</small>
    </button>
  );
}

export function MoodSummary() {
  const { daily, show, insights, date } = useJournal();
  const { mood, energy, rating } = daily.value;
  const points = Array.from(
    { length: 14 },
    (_, index) => insights.days.find((item) => item.date === shiftDay(TODAY, index - 13))?.rating,
  );
  return (
    <button className="paper mood-summary" onClick={() => show("checkin")}>
      <Face mood={mood} size={56} />
      <span>
        <small>{date === TODAY ? "Today’s mood" : shortDate(date)}</small>
        <b>{MOODS.find((item) => item.id === mood)?.label ?? "Check in"}</b>
      </span>
      <span className="mood-note">
        {energy ? `${energy[0].toUpperCase()}${energy.slice(1)} energy` : "Add energy"}
        <small>{rating !== null ? `Day rating · ${rating}/10` : "Rate your day"}</small>
      </span>
      <svg className="spark" viewBox="0 0 110 36" aria-label="Last 14 days of ratings" role="img">
        {points.map((value, index) => {
          const before = points[index - 1];
          if (value == null) return null;
          return (
            <g key={index} fill="currentColor" stroke="currentColor" strokeWidth="1.7">
              <circle cx={index * 8 + 3} cy={33 - value * 3} r={index === 13 ? 2 : 0.4} />
              {before != null && (
                <line
                  x1={index * 8 - 5}
                  y1={33 - before * 3}
                  x2={index * 8 + 3}
                  y2={33 - value * 3}
                />
              )}
            </g>
          );
        })}
      </svg>
      <Icon name="chevronRight" />
    </button>
  );
}
