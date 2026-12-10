"use client";
import { useEffect, useState } from "react";
import {
  Mail,
  Plus,
  LockKeyhole,
  ArrowUpRight,
  Search,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Sheet } from "@/components/sheet";
import { longDate, shortDate } from "@/lib/format";
import {
  MOOD_LABELS,
  type JournalModel,
  type JournalActions,
  type Letter,
  type TimelineControl,
} from "./model";
const wrap = "mx-auto max-w-[1000px] px-5 py-9 @min-[640px]/journal:px-12";
export function JournalTimeline({
  model,
  onNavigate,
  control,
}: {
  model: JournalModel;
  onNavigate: (date: string, collectionId: string) => void;
  control?: TimelineControl;
}) {
  const [text, setText] = useState(""),
    [mood, setMood] = useState(""),
    [collection, setCollection] = useState(""),
    [tag, setTag] = useState("");
  const onFilters = control?.onFilters;
  useEffect(() => {
    if (!onFilters) return;
    const timer = setTimeout(
      () => onFilters({ text, mood, collectionId: collection, tag }),
      300,
    );
    return () => clearTimeout(timer);
  }, [text, mood, collection, tag, onFilters]);
  const entries = (control?.entries ?? model.entries)
    .filter(
      (e) =>
        (!!collection ||
          !model.collections.find((c) => c.id === e.collectionId)?.archived) &&
        (!collection || e.collectionId === collection) &&
        (!text ||
          [e.title, e.thoughts, e.answer]
            .join(" ")
            .toLowerCase()
            .includes(text.toLowerCase())) &&
        (!tag || e.tags.includes(tag)) &&
        (!mood || model.checkins.find((c) => c.date === e.date)?.mood === mood),
    )
    .sort((a, b) => b.date.localeCompare(a.date));
  return (
    <section className={wrap}>
      <h1 className="font-serif text-3xl font-medium tracking-[-0.03em]">
        Timeline
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        A record of the ordinary, and everything else.
      </p>
      {control?.error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
        >
          {control.error}
          <Button variant="ghost" onClick={control.onRetry}>
            Retry
          </Button>
        </div>
      )}
      <div className="my-7 grid grid-cols-2 gap-2 @min-[640px]/journal:grid-cols-[1fr_auto_auto_auto]">
        <Input
          aria-label="Search your entries"
          placeholder="Search your entries"
          maxLength={200}
          value={text}
          onValueChange={setText}
          className="col-span-2 @min-[640px]/journal:col-span-1"
          leading={<Search size={14} />}
        />
        <Filter
          label="Mood"
          value={mood}
          onChange={setMood}
          options={MOOD_LABELS.map((v) => [v, v])}
        />
        <Filter
          label="Collection"
          value={collection}
          onChange={setCollection}
          options={model.collections.map((c) => [c.id, c.name])}
        />
        <Filter
          label="Tag"
          value={tag}
          onChange={setTag}
          options={[...new Set(model.entries.flatMap((e) => e.tags))].map(
            (t) => [t, t],
          )}
        />
      </div>
      <p className="mb-2 text-xs text-muted-foreground">
        {control?.loading ? "Loading…" : entries.length}{" "}
        {entries.length === 1 ? "entry" : "entries"}
      </p>
      <div className="divide-y divide-border">
        {entries.map((e) => (
          <button
            key={e.date + e.collectionId}
            onClick={() => onNavigate(e.date, e.collectionId)}
            className="group grid w-full gap-3 py-6 text-left @min-[640px]/journal:grid-cols-[100px_1fr_20px] focus-visible:outline-2 focus-visible:outline-ring"
          >
            <span className="text-xs text-muted-foreground">
              {shortDate(e.date)}
            </span>
            <div className="min-w-0">
              <h2 className="font-serif text-lg font-medium group-hover:text-primary">
                {e.title || "Untitled entry"}
              </h2>
              <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-muted-foreground">
                {e.thoughts.replace(/[#*_>]/g, "") ||
                  e.answer ||
                  "A quiet check-in."}
              </p>
              <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-muted-foreground">
                <span>
                  {model.collections.find((c) => c.id === e.collectionId)?.name}
                </span>
                {e.tags.map((t) => (
                  <span key={t} className="rounded bg-secondary px-1.5">
                    #{t}
                  </span>
                ))}
              </div>
            </div>
            <ArrowUpRight
              size={16}
              className="hidden text-muted-foreground @min-[640px]/journal:block"
            />
          </button>
        ))}
      </div>
      {control?.nextCursor && (
        <Button
          className="my-5"
          variant="outline"
          loading={control.loading}
          onClick={control.onLoadMore}
        >
          Load more entries
        </Button>
      )}
      {!entries.length && !control?.loading && (
        <div className="py-16 text-center">
          <BookOpen size={28} className="mx-auto text-muted-foreground" />
          <h2 className="mt-5 font-serif text-xl">No entries here yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Try a different filter, or give today a few words.
          </p>
        </div>
      )}
    </section>
  );
}
function Filter({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[][];
}) {
  return (
    <select
      aria-label={"Filter by " + label.toLowerCase()}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 min-w-0 rounded-lg border border-border bg-card px-3 text-xs"
    >
      <option value="">All {label.toLowerCase()}s</option>
      {options.map(([v, label]) => (
        <option key={v} value={v}>
          {label}
        </option>
      ))}
    </select>
  );
}
export function JournalInsights({
  model,
  today,
}: {
  model: JournalModel;
  today: string;
}) {
  const [range, setRange] = useState(30);
  const summaryStatus = model.summaryStatus?.[range];
  if (summaryStatus === "pending" || summaryStatus === "error")
    return (
      <section className={wrap}>
        <h1 className="font-serif text-3xl font-medium">Insights</h1>
        {summaryStatus === "error" ? (
          <div role="alert" className="mt-8 text-sm text-destructive">
            Your insights could not be loaded.{" "}
            <Button variant="ghost" onClick={model.onRetry}>
              Retry
            </Button>
          </div>
        ) : (
          <div
            aria-label="Loading journal insights"
            role="status"
            className="mt-8 space-y-8"
          >
            <div className="grid grid-cols-2 gap-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-20 rounded-lg bg-muted motion-safe:animate-pulse"
                />
              ))}
            </div>
            <div className="h-60 rounded-xl border border-border bg-card" />
          </div>
        )}
      </section>
    );
  const start = new Date(today + "T12:00:00Z");
  start.setUTCDate(start.getUTCDate() - range + 1);
  const startKey = start.toISOString().slice(0, 10);
  const summary = model.summaries?.[range];
  const checkins = summary
    ? summary.days.map((c) => ({ ...c, factors: c.factors ?? [] }))
    : model.checkins.filter((c) => c.date >= startKey && c.date <= today);
  const entries = model.entries.filter(
    (e) => e.date >= startKey && e.date <= today,
  );
  const rated = checkins.filter((c) => c.rating !== null);
  const average = rated.length
    ? rated.reduce((n, c) => n + c.rating!, 0) / rated.length
    : null;
  const words =
    summary?.wordCount ??
    entries.reduce(
      (n, e) =>
        n +
        ([e.thoughts, e.answer].join(" ").trim()
          ? [e.thoughts, e.answer].join(" ").trim().split(/\s+/).length
          : 0),
      0,
    );
  const days =
    summary?.activity?.length ?? new Set(entries.map((e) => e.date)).size;
  const points = Array.from({ length: range }, (_, i) => {
    const d = new Date(start);
    d.setUTCDate(d.getUTCDate() + i);
    const key = d.toISOString().slice(0, 10);
    return {
      date: key,
      rating: checkins.find((c) => c.date === key)?.rating ?? null,
    };
  });
  const factors = [...new Set(checkins.flatMap((c) => c.factors))].map(
    (factor) => {
      const yes = rated.filter((c) => c.factors.includes(factor)),
        no = rated.filter((c) => !c.factors.includes(factor));
      return {
        factor,
        yes: yes.length,
        no: no.length,
        difference:
          yes.length >= 3 && no.length >= 3
            ? yes.reduce((n, c) => n + c.rating!, 0) / yes.length -
              no.reduce((n, c) => n + c.rating!, 0) / no.length
            : null,
      };
    },
  );
  return (
    <section className={wrap}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-[-0.03em]">
            Insights
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Patterns in your own words and check-ins.
          </p>
        </div>
        <div className="flex rounded-lg border border-border p-1">
          {[30, 90].map((r) => (
            <Button
              key={r}
              size="sm"
              variant={range === r ? "secondary" : "ghost"}
              onClick={() => setRange(r)}
              aria-pressed={range === r}
            >
              {r} days
            </Button>
          ))}
        </div>
      </div>
      <div className="my-8 grid grid-cols-2 gap-y-7 border-y border-border py-6 @min-[640px]/journal:grid-cols-4">
        {[
          ["Day rating", average === null ? "—" : average.toFixed(1) + " / 10"],
          ["Days checked in", checkins.length],
          ["Days with writing", days],
          ["Words written", words.toLocaleString()],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-2 font-serif text-2xl font-medium tabular-nums">
              {value}
            </p>
          </div>
        ))}
      </div>
      <section className="rounded-xl border border-border bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">Day rating over time</h2>
          <span className="text-xs text-muted-foreground">
            {rated.length} rated days · gaps stay empty
          </span>
        </div>
        <svg
          role="img"
          aria-label="Day ratings from zero to ten. Missing ratings are gaps."
          viewBox="0 0 640 180"
          className="mt-6 block w-full"
        >
          <title>Day rating over time</title>
          {[0, 5, 10].map((n) => (
            <g key={n}>
              <line
                x1="25"
                x2="630"
                y1={155 - n * 13}
                y2={155 - n * 13}
                stroke="var(--border)"
                strokeDasharray="3 4"
              />
              <text
                x="0"
                y={159 - n * 13}
                fill="var(--muted-foreground)"
                fontSize="11"
              >
                {n}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            p.rating !== null ? (
              <g key={p.date}>
                {i > 0 && points[i - 1].rating !== null && (
                  <line
                    x1={25 + ((i - 1) * 605) / (range - 1)}
                    y1={155 - points[i - 1].rating! * 13}
                    x2={25 + (i * 605) / (range - 1)}
                    y2={155 - p.rating * 13}
                    stroke="var(--primary)"
                    strokeWidth="1.8"
                  />
                )}
                <circle
                  cx={25 + (i * 605) / (range - 1)}
                  cy={155 - p.rating * 13}
                  r="3"
                  fill="var(--primary)"
                >
                  <title>
                    {p.date}: {p.rating} / 10
                  </title>
                </circle>
              </g>
            ) : null,
          )}
        </svg>
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="cursor-pointer">View rating data</summary>
          <table className="mt-3 w-full text-left">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day rating</th>
              </tr>
            </thead>
            <tbody>
              {points.map((p) => (
                <tr key={p.date}>
                  <td className="py-1">{p.date}</td>
                  <td>{p.rating ?? "Not rated"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </section>
      <div className="mt-6 grid gap-8 @min-[640px]/journal:grid-cols-2">
        <section>
          <h2 className="text-sm font-medium">Mood mix</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Each daily check-in counts once.
          </p>
          <div className="mt-5 space-y-3">
            {MOOD_LABELS.map((m) => {
              const count = checkins.filter((c) => c.mood === m).length;
              return (
                <div
                  key={m}
                  className="grid grid-cols-[75px_1fr_24px] items-center gap-3 text-xs"
                >
                  <span className="capitalize">{m}</span>
                  <div className="h-1.5 rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{
                        width:
                          (checkins.length
                            ? (count / checkins.length) * 100
                            : 0) + "%",
                      }}
                    />
                  </div>
                  <span className="text-right tabular-nums text-muted-foreground">
                    {count}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
        <section>
          <h2 className="text-sm font-medium">What lifts and what weighs</h2>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            A comparison needs at least three rated days with a factor and three
            without.
          </p>
          <div className="mt-5 space-y-4">
            {factors.length ? (
              factors.map((f) => (
                <div
                  key={f.factor}
                  className="flex justify-between gap-4 border-b border-border pb-3 text-xs"
                >
                  <span className="capitalize">{f.factor}</span>
                  <span className="text-muted-foreground">
                    {f.difference === null
                      ? "Not enough evidence"
                      : (f.difference > 0 ? "+" : "") +
                        f.difference.toFixed(1) +
                        " points"}{" "}
                    · {f.yes} with / {f.no} without
                  </span>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                Factors will appear as you check in.
              </p>
            )}
          </div>
          <p className="mt-5 text-xs leading-relaxed text-muted-foreground">
            Based on your own record. Correlation is not causation. A quiet day
            is part of the record.
          </p>
        </section>
      </div>
    </section>
  );
}
export function JournalLetters({
  model,
  actions,
  today,
  onDraftChange,
}: {
  model: JournalModel;
  actions: JournalActions;
  today: string;
  onDraftChange?: (dirty: boolean) => void;
}) {
  const [compose, setCompose] = useState(false),
    [title, setTitle] = useState(""),
    [letter, setLetter] = useState(""),
    [opensOn, setOpensOn] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [read, setRead] = useState<Letter | null>(null);
  useEffect(() => {
    onDraftChange?.(!!(title.trim() || letter.trim() || opensOn));
  }, [title, letter, opensOn, onDraftChange]);
  const nextDate = new Date(today + "T12:00:00Z");
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  const tomorrow = nextDate.toISOString().slice(0, 10);
  const closeCompose = (open: boolean) => {
    if (
      !open &&
      (title.trim() || letter.trim()) &&
      !window.confirm("Keep this unsealed letter draft and close the panel?")
    )
      return;
    setCompose(open);
  };
  const seal = async () => {
    setBusy(true);
    setError("");
    try {
      await actions.sealLetter({ date: today, title, letter, opensOn });
      setCompose(false);
      setTitle("");
      setLetter("");
      setOpensOn("");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Could not seal your letter. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };
  const open = async (l: Letter) => {
    try {
      setRead(await actions.openLetter(l));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not open this letter.");
    }
  };
  return (
    <section className={wrap}>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div>
          <h1 className="font-serif text-3xl font-medium tracking-[-0.03em]">
            Letters
          </h1>
          <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            A private note to your future self. Sealed until the date you
            choose.
          </p>
        </div>
        <Button onClick={() => setCompose(true)} icon={<Plus size={14} />}>
          Write a letter
        </Button>
      </div>
      {error && (
        <p className="mt-5 text-sm text-destructive" role="alert">
          {error}
        </p>
      )}
      <div className="mt-9 divide-y divide-border">
        {model.lettersStatus === "pending" && (
          <p role="status" className="py-8 text-sm text-muted-foreground">
            Opening your letters…
          </p>
        )}
        {model.lettersStatus === "error" && (
          <p role="alert" className="py-8 text-sm text-destructive">
            Your letters could not be loaded.{" "}
            <Button variant="ghost" onClick={model.onRetry}>
              Retry
            </Button>
          </p>
        )}
        {model.letters.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center gap-4 py-6">
            <div className="grid size-11 place-items-center rounded-lg bg-secondary text-muted-foreground">
              {l.opened ? <Mail size={20} /> : <LockKeyhole size={18} />}
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="break-words font-serif text-lg">
                {l.title || "A letter to myself"}
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {l.opened
                  ? "Opened"
                  : l.opensOn <= today
                    ? "Ready to open"
                    : "Sealed"}{" "}
                · Written {longDate(l.date)} · Opens {longDate(l.opensOn)}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={l.opensOn > today}
              onClick={() => void open(l)}
            >
              {l.opened
                ? "Read letter"
                : l.opensOn <= today
                  ? "Open letter"
                  : "Sealed"}
            </Button>
          </div>
        ))}
      </div>
      {!model.letters.length &&
        !model.lettersStatus?.match(/pending|error/) && (
          <div className="py-20 text-center">
            <Mail size={32} className="mx-auto text-muted-foreground" />
            <h2 className="mt-6 font-serif text-xl">
              Something for a future you
            </h2>
            <p className="mx-auto mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
              You can write a letter without a journal entry. There is no limit
              to how many you send forward.
            </p>
            <Button
              variant="ghost"
              className="mt-4"
              onClick={() => setCompose(true)}
            >
              Write your first letter
            </Button>
          </div>
        )}
      <Sheet
        open={compose}
        onOpenChange={closeCompose}
        title="To a future you"
        description="Once sealed, your title and words cannot be edited."
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void seal();
          }}
          className="space-y-5"
        >
          <Input
            label="Letter title"
            value={title}
            maxLength={80}
            onValueChange={setTitle}
          />
          <div>
            <label
              className="mb-2 block text-xs font-medium"
              htmlFor="future-letter"
            >
              Your letter
            </label>
            <textarea
              id="future-letter"
              required
              maxLength={10000}
              value={letter}
              onChange={(e) => setLetter(e.target.value)}
              className="min-h-64 w-full resize-y rounded-lg border border-border bg-card p-3 text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-ring"
              placeholder="Dear future me…"
            />
          </div>
          <Input
            label="Open on"
            type="date"
            required
            min={tomorrow}
            value={opensOn}
            onValueChange={setOpensOn}
          />
          <p className="text-xs leading-relaxed text-muted-foreground">
            Sealing keeps this letter unreadable until its date. It stays
            encrypted in storage; this is not end-to-end encryption.
          </p>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button type="submit" loading={busy} icon={<LockKeyhole size={13} />}>
            Seal letter
          </Button>
        </form>
      </Sheet>
      <Sheet
        open={!!read}
        onOpenChange={(v) => {
          if (!v) setRead(null);
        }}
        title={read?.title || "A letter to myself"}
        description={read ? "Written " + longDate(read.date) : ""}
      >
        <p className="whitespace-pre-wrap break-words text-base leading-[1.85]">
          {read?.letter}
        </p>
      </Sheet>
    </section>
  );
}
