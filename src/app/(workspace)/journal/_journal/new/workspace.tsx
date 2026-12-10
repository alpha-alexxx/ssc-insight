"use client";
import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  PanelRight,
  Maximize2,
  Minimize2,
  LockKeyhole,
  LayoutTemplate,
  Plus,
  BookOpen,
  Mail,
  ChartNoAxesCombined,
  Clock3,
  Check,
  X,
  Smile,
  Meh,
  Frown,
  Sun,
  Cloud,
  Moon,
  Wind,
  Sprout,
} from "lucide-react";
import { Button } from "@/components/button";
import { Input } from "@/components/input";
import { Sheet } from "@/components/sheet";
import { Slider } from "@/components/slider";
import { TagInput } from "@/components/tag-input";
import { cn } from "@/lib/utils";
import { longDate } from "@/lib/format";
import { JournalWriting } from "./writing";
import { useJournalDrafts } from "./use-drafts";
import {
  COLORS,
  COLOR_NAMES,
  FACTORS,
  MOOD_LABELS,
  TEMPLATES,
  emptyCheckin,
  emptyEntry,
  type Checkin,
  type Collection,
  type Entry,
  type JournalActions,
  type JournalModel,
  type TimelineControl,
} from "./model";
import { JournalTimeline, JournalInsights, JournalLetters } from "./views";
import { journalLocationHref, readJournalLocation } from "./location";
type View = "today" | "timeline" | "insights" | "letters";
type Inspector = "checkin" | "prompt" | "calendar";
const MoodIcons = [Smile, Wind, Sprout, Meh, Moon, Cloud, Frown, Sun];
const stepDate = (date: string, n: number) => {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export function JournalWorkspace({
  model,
  actions,
  today,
  initialDate = today,
  initialCollectionId = "personal",
  initialView = "today",
  syncLocation = false,
  onFocusChange,
  onSelectionChange,
  timeline,
  loading = false,
  error,
  onRetry,
}: {
  model: JournalModel;
  actions: JournalActions;
  today: string;
  initialDate?: string;
  initialCollectionId?: string;
  initialView?: View;
  syncLocation?: boolean;
  onFocusChange?: (focus: boolean) => void;
  onSelectionChange?: (date: string, collectionId: string) => void;
  timeline?: TimelineControl;
  loading?: boolean;
  error?: string;
  onRetry?: () => void;
}) {
  const [view, setView] = useState<View>(initialView),
    [date, setDate] = useState(initialDate),
    [collectionId, setCollectionId] = useState(initialCollectionId),
    [focus, setFocus] = useState(false),
    [tools, setTools] = useState(false),
    [inspector, setInspector] = useState<Inspector>("checkin"),
    [templates, setTemplates] = useState(false),
    [manage, setManage] = useState(false),
    [privacy, setPrivacy] = useState(false);
  const [letterDirty, setLetterDirty] = useState(false);
  const {
    drafts,
    checkins,
    editEntry,
    editCheckin,
    saveStatus,
    saveError,
    setSaveError,
    saveNow,
    conflict,
    copyDrafts,
    dirty,
    leave,
  } = useJournalDrafts(actions, letterDirty);
  const [undo, setUndo] = useState<{ previous: string; applied: string } | null>(null),
    [wide, setWide] = useState(false),
    [promptIndex, setPromptIndex] = useState(0);
  const wrapper = useRef<HTMLDivElement>(null);
  const key = collectionId + ":" + date;
  const savedEntry = model.entries.find(
    (e) => e.date === date && e.collectionId === collectionId,
  );
  const entry = drafts[key] ?? savedEntry ?? emptyEntry(date, collectionId);
  const checkin =
    checkins[date] ??
    model.checkins.find((e) => e.date === date) ??
    emptyCheckin(date);
  const activeCollection = model.collections.find((c) => c.id === collectionId);
  const archived = !!activeCollection?.archived;
  useEffect(() => {
    const el = wrapper.current;
    if (!el) return;
    const observer = new ResizeObserver(([e]) =>
      setWide(e.contentRect.width >= 1120),
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => onFocusChange?.(false), [onFocusChange]);
  useEffect(() => {
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && focus) {
        setFocus(false);
        onFocusChange?.(false);
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [focus, onFocusChange]);
  const patch = (value: Partial<Entry>) => {
    if (!archived && !loading) editEntry(entry, { ...entry, ...value });
  };
  const patchCheck = (value: Partial<Checkin>) => {
    if (!loading) editCheckin(checkin, { ...checkin, ...value });
  };
  const navigate = (next: string, c = collectionId) => {
    if (next !== date || c !== collectionId) {
      if (!leave()) return;
    }
    setDate(next);
    setCollectionId(c);
    setView("today");
    if (syncLocation && (next !== date || c !== collectionId)) {
      history.pushState(null, "", journalLocationHref(location.href, {
        date: next, collectionId: c, view: "today",
      }));
    }
  };
  useEffect(() => {
    if (!syncLocation) return;
    const pop = () => {
      if (!leave()) {
        history.replaceState(null, "", journalLocationHref(location.href, {
          date, collectionId, view,
        }));
        return;
      }
      const target = readJournalLocation(location.search, today);
      setDate(target.date);
      setCollectionId(target.collectionId);
      setView(target.view);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [syncLocation, leave, date, collectionId, today, view]);
  // The server supplies the day, but the view and collection also live in the
  // URL. Reconcile those once after hydration without adding a history entry;
  // this makes a directly opened timeline/insights/letters URL render the same
  // state that Back/Forward will later restore.
  const locationInitialized = useRef(false);
  useEffect(() => {
    if (!syncLocation || locationInitialized.current) return;
    locationInitialized.current = true;
    const target = readJournalLocation(location.search, today);
    setDate(target.date);
    setCollectionId(target.collectionId);
    setView(target.view);
  }, [syncLocation, today]);
  const selectView = (next: View) => {
    setView(next);
    if (syncLocation) {
      history.pushState(null, "", journalLocationHref(location.href, {
        date, collectionId, view: next,
      }));
    }
  };
  const setFocused = (value: boolean) => {
    setFocus(value);
    setTools(false);
    onFocusChange?.(value);
  };
  useEffect(() => {
    onSelectionChange?.(date, collectionId);
  }, [date, collectionId, onSelectionChange]);
  const inspectorBody = (
    <div className="min-w-0">
      <div
        className="flex items-center border-b border-border px-3"
        role="tablist"
        aria-label="Reflection tools"
      >
        {(["checkin", "prompt", "calendar"] as Inspector[]).map((tab) => (
          <button
            key={tab}
            role="tab"
            aria-selected={inspector === tab}
            tabIndex={inspector === tab ? 0 : -1}
            onKeyDown={(event) => {
              const tabs: Inspector[] = ["checkin", "prompt", "calendar"];
              const index = tabs.indexOf(tab);
              const next =
                event.key === "Home"
                  ? 0
                  : event.key === "End"
                    ? 2
                    : event.key === "ArrowRight"
                      ? (index + 1) % 3
                      : event.key === "ArrowLeft"
                        ? (index + 2) % 3
                        : -1;
              if (next < 0) return;
              event.preventDefault();
              setInspector(tabs[next]);
              event.currentTarget.parentElement
                ?.querySelectorAll<HTMLButtonElement>("[role=tab]")
                [next]?.focus();
            }}
            aria-controls={"journal-inspector-" + tab}
            className={cn(
              "min-h-12 flex-1 border-b-2 px-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-ring",
              inspector === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
            onClick={() => setInspector(tab)}
          >
            {tab === "checkin"
              ? "Check-in"
              : tab === "prompt"
                ? "Prompt"
                : "Calendar"}
          </button>
        ))}
      </div>
      <div
        id={"journal-inspector-" + inspector}
        role="tabpanel"
        className="min-w-0 p-5"
      >
        {inspector === "checkin" && (
          <>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold">Daily check-in</h2>
              <span className="rounded bg-secondary px-1.5 py-0.5 text-[10px] text-muted-foreground">
                Optional
              </span>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              One check-in for your day, across every collection. Skip anything
              you like.
            </p>
            <section className="mt-7">
              <div className="mb-3 flex justify-between gap-2">
                <h3 className="text-xs font-medium">How are you feeling?</h3>
                <button
                  className="text-xs text-muted-foreground underline-offset-4 hover:underline"
                  onClick={() => patchCheck({ mood: null })}
                >
                  Clear
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {MOOD_LABELS.map((m, i) => {
                  const Glyph = MoodIcons[i];
                  return (
                    <button
                      key={m}
                      aria-pressed={checkin.mood === m}
                      onClick={() =>
                        patchCheck({ mood: checkin.mood === m ? null : m })
                      }
                      className={cn(
                        "flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 rounded-lg border text-[10px] capitalize transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        checkin.mood === m
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-transparent text-muted-foreground hover:border-border hover:bg-accent",
                      )}
                    >
                      <Glyph size={22} strokeWidth={1.4} />
                      {m}
                    </button>
                  );
                })}
              </div>
            </section>
            <section className="mt-6 border-t border-border pt-5">
              <div className="flex justify-between">
                <h3 className="text-xs font-medium">How was your day?</h3>
                <button
                  className="text-xs text-muted-foreground hover:underline"
                  onClick={() => patchCheck({ rating: null })}
                >
                  Clear
                </button>
              </div>
              <div className="my-4 flex items-baseline gap-1.5">
                <output className="font-serif text-4xl font-medium tabular-nums">
                  {checkin.rating ?? "—"}
                </output>
                <span className="text-xs text-muted-foreground">/ 10</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {checkin.rating === null
                    ? "Not rated"
                    : checkin.rating >= 8
                      ? "A good day"
                      : checkin.rating >= 5
                        ? "Somewhere in between"
                        : "A difficult day"}
                </span>
              </div>
              <Slider
                label="Day rating from zero to ten"
                min={0}
                max={10}
                step={1}
                value={checkin.rating ?? 0}
                onValueChange={(values) => patchCheck({ rating: values[0] })}
              />
              <div className="mt-2 flex justify-between text-[10px] text-muted-foreground">
                <span>0 · Difficult</span>
                <span>10 · Wonderful</span>
              </div>
            </section>
            <section className="mt-6 grid grid-cols-2 gap-4 border-t border-border pt-5">
              <div>
                <h3 className="mb-2 text-xs font-medium">Energy</h3>
                <select
                  aria-label="Energy level"
                  className="h-10 w-full min-w-0 rounded-lg border border-border bg-card px-2 text-sm"
                  value={checkin.energy ?? ""}
                  onChange={(e) =>
                    patchCheck({ energy: e.target.value || null })
                  }
                >
                  <option value="">Not set</option>
                  <option value="low">Low</option>
                  <option value="steady">Steady</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div>
                <h3 className="mb-2 text-xs font-medium">Sleep · hours</h3>
                <Input
                  aria-label="Sleep hours"
                  type="number"
                  min={0}
                  max={24}
                  step={0.5}
                  placeholder="—"
                  value={checkin.sleep ?? ""}
                  onValueChange={(v) => {
                    const n = Number(v);
                    if (
                      v === "" ||
                      (n >= 0 && n <= 24 && Number.isInteger(n * 2))
                    )
                      patchCheck({ sleep: v === "" ? null : n });
                  }}
                  inputClassName="text-base"
                />
              </div>
            </section>
            <section className="mt-6 border-t border-border pt-5">
              <h3 className="mb-3 text-xs font-medium">
                What shaped your day?
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {FACTORS.map((f) => (
                  <button
                    key={f}
                    aria-pressed={checkin.factors.includes(f)}
                    className={cn(
                      "min-h-8 rounded-full border px-2.5 text-[11px] pointer-coarse:min-h-11",
                      checkin.factors.includes(f)
                        ? "border-primary/30 bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:bg-accent",
                    )}
                    onClick={() =>
                      patchCheck({
                        factors: checkin.factors.includes(f)
                          ? checkin.factors.filter((x) => x !== f)
                          : [...checkin.factors, f],
                      })
                    }
                  >
                    {f}
                  </button>
                ))}
              </div>
            </section>
            <div className="mt-6 border-t border-border pt-5">
              <Input
                label="One thing you’re grateful for"
                placeholder="Something small counts"
                maxLength={140}
                value={checkin.gratitude}
                onValueChange={(v) => patchCheck({ gratitude: v })}
              />
            </div>
          </>
        )}
        {inspector === "prompt" && (
          <>
            <h2 className="text-sm font-semibold">A question for today</h2>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              Reviewed library prompts. Your writing and answers are never sent
              to AI.
            </p>
            <blockquote className="my-6 font-serif text-lg leading-relaxed">
              {model.prompts[promptIndex] ??
                "The prompt library could not be loaded."}
            </blockquote>
            <select
              aria-label="Browse journal prompts"
              className="min-h-11 w-full min-w-0 rounded-lg border border-border bg-card px-2 text-sm"
              value={promptIndex}
              onChange={(e) => setPromptIndex(Number(e.target.value))}
            >
              {model.prompts.map((q, i) => (
                <option key={q} value={i}>
                  {q}
                </option>
              ))}
            </select>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  setPromptIndex(
                    (promptIndex + 1) % Math.max(model.prompts.length, 1),
                  )
                }
              >
                Another question
              </Button>
              <Button
                disabled={!model.prompts.length || archived}
                onClick={() => patch({ prompt: model.prompts[promptIndex] })}
              >
                Use this question
              </Button>
            </div>
            {entry.prompt && (
              <p className="mt-6 rounded-lg bg-secondary p-3 text-sm leading-relaxed">
                <span className="mb-1 block text-[11px] text-muted-foreground">
                  Attached to this entry
                </span>
                {entry.prompt}
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={archived || loading}
                  onClick={() => patch({ prompt: null })}
                >
                  Remove question
                </Button>
              </p>
            )}
            <label
              className="mt-6 block text-xs font-medium"
              htmlFor="journal-answer"
            >
              Your answer
            </label>
            <textarea
              id="journal-answer"
              disabled={archived || loading}
              maxLength={4000}
              value={entry.answer}
              onChange={(e) => patch({ answer: e.target.value })}
              placeholder="Take your time…"
              className="mt-3 min-h-52 w-full resize-y rounded-lg border border-border bg-card p-3 text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-ring"
            />
            <p className="mt-2 text-xs text-muted-foreground">
              {entry.answer.length.toLocaleString()} / 4,000 · Changing the
              question keeps your answer.
            </p>
          </>
        )}
        {inspector === "calendar" && (
          <JournalCalendar
            date={date}
            today={today}
            entries={model.entries}
            memories={model.summaries?.[30]?.memoryEntries ?? []}
            onNavigate={navigate}
          />
        )}
      </div>
    </div>
  );
  return (
    <div
      ref={wrapper}
      className="@container/journal flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground [&_button]:focus-visible:outline-ring"
    >
      <header className="flex min-h-14 min-w-0 flex-wrap items-center gap-x-2 gap-y-1 border-b border-border bg-card px-3 py-2 @min-[640px]/journal:px-5">
        <nav
          className="flex max-w-full min-w-0 flex-wrap items-center gap-0.5"
          aria-label="Journal views"
        >
          {(
            [
              ["today", "Today", BookOpen],
              ["timeline", "Timeline", Clock3],
              ["insights", "Insights", ChartNoAxesCombined],
              ["letters", "Letters", Mail],
            ] as const
          ).map(([id, label, Glyph]) => (
            <Button
              key={id}
              variant={view === id ? "secondary" : "ghost"}
              size="sm"
              aria-current={view === id ? "page" : undefined}
              className="h-10 gap-1.5 px-2 pointer-coarse:h-11 @min-[640px]/journal:px-3"
                onClick={() => selectView(id)}
            >
              <Glyph size={14} />
              <span>{label}</span>
            </Button>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-1">
          <button
            onClick={() => setPrivacy(true)}
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent @min-[780px]/journal:w-auto @min-[780px]/journal:gap-1.5 @min-[780px]/journal:px-2"
            aria-label="Privacy and encryption"
          >
            <LockKeyhole size={13} />
            <span className="hidden text-[11px] @min-[780px]/journal:block">
              Private & encrypted
            </span>
          </button>
          {view === "today" && (
            <>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Choose template"
                onClick={() => setTemplates(true)}
              >
                <LayoutTemplate size={15} />
              </Button>
              <Button
                variant="ghost"
                size={focus ? "sm" : "icon"}
                aria-label={focus ? "Exit focus mode" : "Focus mode"}
                aria-pressed={focus}
                onClick={() => setFocused(!focus)}
              >
                {focus ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
                {focus && <span className="ml-1">Exit focus</span>}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open reflection tools"
                aria-expanded={tools}
                onClick={() => setTools(!tools)}
                className="@min-[1120px]/journal:hidden"
              >
                <PanelRight size={16} />
              </Button>
            </>
          )}
        </div>
      </header>
      <div className="flex min-h-0 min-w-0 flex-1">
        <div className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
          <section
            hidden={view !== "today"}
            aria-label="Today’s journal"
            className="mx-auto min-w-0 max-w-[960px] px-3 pb-10 pt-7 @min-[640px]/journal:px-10 @min-[640px]/journal:pt-10"
          >
            <div className="mb-6 flex min-w-0 flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="font-serif text-[clamp(1.4rem,1rem+1cqi,2rem)] font-medium tracking-[-0.03em]">
                  {longDate(date)}
                </h1>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {date === today
                    ? "A little space for your day."
                    : "A page from your own history."}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Previous day"
                  onClick={() => navigate(stepDate(date, -1))}
                >
                  <ChevronLeft size={16} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => navigate(today)}
                  disabled={date === today}
                >
                  Today
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Next day"
                  disabled={date >= today}
                  onClick={() => navigate(stepDate(date, 1))}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <select
                aria-label="Journal collection"
                value={collectionId}
                onChange={(e) => navigate(date, e.target.value)}
                className="h-9 max-w-full rounded-lg border border-border bg-card px-3 text-xs font-medium"
              >
                {model.collections
                  .filter((c) => !c.archived || c.id === collectionId)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.archived ? " (archived)" : ""}
                    </option>
                  ))}
              </select>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Manage collections"
                onClick={() => setManage(true)}
              >
                <Plus size={14} />
              </Button>
              <span
                className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground"
                role="status"
              >
                <Check size={12} />
                {saveStatus}
              </span>
              <Button
                size="sm"
                variant="ghost"
                disabled={!dirty}
                onClick={saveNow}
              >
                Save
              </Button>
            </div>
            {error && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-destructive/30 p-4 text-sm text-destructive"
              >
                {error}
                <Button variant="ghost" onClick={onRetry}>
                  Retry
                </Button>
              </div>
            )}
            {saveError && (
              <div
                role="alert"
                className="mb-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
              >
                {saveError}
                {conflict ? (
                  <Button
                    variant="ghost"
                    onClick={async () => {
                      if (await copyDrafts()) setSaveError("");
                    }}
                  >
                    Copy drafts
                  </Button>
                ) : (
                  <Button variant="ghost" onClick={saveNow}>
                    Retry save
                  </Button>
                )}
              </div>
            )}
            {archived && (
              <div className="mb-4 rounded-lg border border-border p-3 text-sm text-muted-foreground">
                This collection is archived. Restore it to write here.
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setManage(true)}
                >
                  Collections
                </Button>
              </div>
            )}
            <article
              aria-busy={loading}
              className="min-w-0 rounded-xl border border-border bg-card shadow-[0_12px_35px_-28px_var(--foreground)]"
            >
              <div className="px-5 pb-5 pt-7 @min-[640px]/journal:px-10 @min-[640px]/journal:pt-9">
                <input
                  aria-label="Entry title"
                  maxLength={120}
                  disabled={loading || archived}
                  placeholder="Untitled entry"
                  value={entry.title}
                  onChange={(e) => patch({ title: e.target.value })}
                  className="w-full min-w-0 bg-transparent font-serif text-2xl font-medium leading-snug tracking-[-0.03em] placeholder:text-muted-foreground/65 focus-visible:outline-2 focus-visible:outline-ring @min-[640px]/journal:text-[28px]"
                />
                <div className="mt-4 flex items-center gap-2 text-[11px] text-muted-foreground">
                  <span
                    className="size-1.5 rounded-full bg-primary"
                    style={{ backgroundColor: activeCollection?.color }}
                  />
                  {activeCollection?.name}
                  <span>·</span>
                  <span>
                    {entry.thoughts.trim()
                      ? Math.max(
                          1,
                          Math.ceil(
                            entry.thoughts.trim().split(/\s+/).length / 200,
                          ),
                        ) + " min read"
                      : "Your page, at your pace"}
                  </span>
                </div>
              </div>
              <JournalWriting
                value={entry.thoughts}
                onChange={(thoughts) => patch({ thoughts })}
                disabled={loading || archived}
              />
              {!entry.thoughts && (
                <div className="px-5 pb-8 @min-[640px]/journal:px-10">
                  <p className="mb-3 text-xs text-muted-foreground">
                    Or begin with a little structure
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {TEMPLATES.slice(0, 3).map((t) => (
                      <Button
                        key={t.name}
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setUndo({ previous: entry.thoughts, applied: t.body });
                          patch({ thoughts: t.body });
                        }}
                      >
                        {t.name}
                      </Button>
                    ))}
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setTemplates(true)}
                    >
                      All templates
                    </Button>
                  </div>
                </div>
              )}
              <div className="border-t border-border px-5 py-4 @min-[640px]/journal:px-10">
                <TagInput
                  disabled={archived || loading}
                  label="Entry tags"
                  placeholder="Add tags…"
                  max={6}
                  hint="Up to 6 tags · 24 characters each"
                  value={entry.tags.map((t) => ({ id: t, value: t }))}
                  normalize={(t) => t.trim().toLowerCase()}
                  validate={(t) =>
                    t.length > 24 ? "Keep each tag within 24 characters." : null
                  }
                  onValueChange={(tags) =>
                    patch({
                      tags: tags
                        .filter((t) => !t.error)
                        .map((t) => t.value)
                        .slice(0, 6),
                    })
                  }
                />
              </div>
            </article>
            {undo !== null && entry.thoughts === undo.applied && (
              <div
                role="status"
                className="mt-3 flex items-center gap-3 text-xs text-muted-foreground"
              >
                Template appended.
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    patch({ thoughts: undo.previous });
                    setUndo(null);
                  }}
                >
                  Undo
                </Button>
                <button
                  aria-label="Dismiss template notification"
                  onClick={() => setUndo(null)}
                >
                  <X size={13} />
                </button>
              </div>
            )}
            <footer className="mt-5 flex flex-wrap justify-between gap-3 text-[11px] text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <LockKeyhole size={11} />
                Private to your account · Never sent to AI
              </span>
              <span className="tabular-nums">
                {entry.thoughts.trim()
                  ? entry.thoughts.trim().split(/\s+/).length + " words"
                  : "Empty page"}{" "}
                · {entry.thoughts.length.toLocaleString()} / 20,000
              </span>
            </footer>
          </section>
          {view === "timeline" && (
            <JournalTimeline
              model={model}
              onNavigate={navigate}
              control={timeline}
            />
          )}
          {view === "insights" && (
            <JournalInsights model={model} today={today} />
          )}{" "}
          <div hidden={view !== "letters"}>
            <JournalLetters
              model={model}
              actions={actions}
              today={today}
              onDraftChange={setLetterDirty}
            />
          </div>
        </div>
        {wide && !focus && view === "today" && (
          <aside
            aria-label="Reflection tools"
            className="hidden w-[318px] shrink-0 overflow-y-auto border-l border-border bg-card @min-[1120px]/journal:block"
          >
            {inspectorBody}
          </aside>
        )}
      </div>
      <Sheet
        open={tools && !wide && !focus}
        onOpenChange={setTools}
        title="Reflection tools"
        width={360}
        contentClassName="p-0"
      >
        {!wide && inspectorBody}
      </Sheet>
      <Sheet
        open={templates}
        onOpenChange={setTemplates}
        title="Start with a template"
        description="A little structure, whenever you need it."
      >
        <div className="space-y-2">
          {
            <Button variant="ghost" onClick={() => setTemplates(false)}>
              Keep a blank page
            </Button>
          }
          {TEMPLATES.map((t) => (
            <button
              key={t.name}
              disabled={archived || loading}
              onClick={() => {
                const next =
                  entry.thoughts + (entry.thoughts ? "\n\n" : "") + t.body;
                if (next.length > 20000) {
                  setSaveError(
                    "There is not enough room for this template. Shorten the entry first.",
                  );
                  return;
                }
                setUndo({ previous: entry.thoughts, applied: next });
                patch({ thoughts: next });
                setTemplates(false);
                setView("today");
              }}
              className="block w-full rounded-lg border border-border p-4 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span className="text-sm font-medium">{t.name}</span>
              <span className="mt-1 block text-xs text-muted-foreground">
                {t.description}
              </span>
            </button>
          ))}
        </div>
      </Sheet>
      <Sheet
        open={privacy}
        onOpenChange={setPrivacy}
        title="Private to your account"
      >
        <div className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Your journal is encrypted in storage. The application server can
            decrypt your content after sign-in. This is not end-to-end
            encryption.
          </p>
          <p>
            Your writing, check-ins, prompt answers, and letters are never sent
            to AI. Questions come from a reviewed prompt library.
          </p>
        </div>
      </Sheet>
      <CollectionManager
        open={manage}
        onClose={() => setManage(false)}
        model={model}
        actions={actions}
      />
    </div>
  );
}
function CollectionManager({
  open,
  onClose,
  model,
  actions,
}: {
  open: boolean;
  onClose: () => void;
  model: JournalModel;
  actions: JournalActions;
}) {
  const [name, setName] = useState(""),
    [color, setColor] = useState("#536C8A"),
    [error, setError] = useState("");
  const save = async (c: Collection) => {
    try {
      await actions.saveCollection(c);
      setError("");
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Collection could not save.");
      return false;
    }
  };
  return (
    <Sheet
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
      title="Your collections"
      description="Separate pages, one shared daily check-in."
    >
      <div className="space-y-3">
        {model.collections.map((c) => (
          <div
            key={c.id}
            className="flex min-w-0 flex-wrap items-center gap-2 border-b border-border pb-3"
          >
            <input
              aria-label={"Rename " + c.name}
              maxLength={60}
              defaultValue={c.name}
              onBlur={(e) => {
                if (e.target.value.trim() && e.target.value !== c.name)
                  void save({ ...c, name: e.target.value.trim() });
              }}
              className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-2 py-2 text-sm focus:border-border focus:outline-none"
            />
            <select
              aria-label={"Color for " + c.name}
              value={c.color}
              onChange={(e) => void save({ ...c, color: e.target.value })}
              className="w-24 rounded bg-secondary px-1 py-2 text-xs"
            >
              {COLORS.map((c) => (
                <option key={c} value={c}>
                  {COLOR_NAMES[c]}
                </option>
              ))}
            </select>
            <Button
              size="sm"
              variant="ghost"
              disabled={c.id === "personal"}
              onClick={() => void save({ ...c, archived: !c.archived })}
            >
              {c.archived ? "Restore" : "Archive"}
            </Button>
          </div>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          void save({
            id: "new",
            name: name.trim(),
            color,
            archived: false,
            builtIn: false,
          }).then((saved) => {
            if (saved) setName("");
          });
        }}
        className="mt-8 space-y-3"
      >
        <Input
          label="New collection"
          value={name}
          maxLength={60}
          required
          onValueChange={setName}
          placeholder="A space for…"
        />
        <div className="flex gap-2">
          <select
            aria-label="New collection color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-border bg-card px-2 text-sm"
          >
            {COLORS.map((c) => (
              <option key={c} value={c}>
                {COLOR_NAMES[c]}
              </option>
            ))}
          </select>
          <Button type="submit">Create collection</Button>
        </div>
      </form>
      {error && (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {error}
        </p>
      )}
    </Sheet>
  );
}
function JournalCalendar({
  date,
  today,
  entries,
  memories,
  onNavigate,
}: {
  date: string;
  today: string;
  entries: Entry[];
  memories: { date: string; collectionId: string }[];
  onNavigate: (date: string, collectionId?: string) => void;
}) {
  const memoryEntries = [
    ...new Map(
      [...memories.map((e) => ({ ...e, title: "" })), ...entries].map((e) => [
        e.date + ":" + e.collectionId,
        e,
      ]),
    ).values(),
  ].filter((e) => e.date.slice(5) === date.slice(5) && e.date < date);
  const [month, setMonth] = useState(date.slice(0, 7));
  const first = new Date(month + "-01T12:00:00Z"),
    offset = (first.getUTCDay() + 6) % 7,
    days = new Date(
      first.getUTCFullYear(),
      first.getUTCMonth() + 1,
      0,
    ).getDate();
  const move = (n: number) => {
    const d = new Date(first);
    d.setUTCMonth(d.getUTCMonth() + n);
    setMonth(d.toISOString().slice(0, 7));
  };
  return (
    <>
      <div className="flex items-center justify-between">
        <Button
          size="icon"
          variant="ghost"
          aria-label="Previous month"
          onClick={() => move(-1)}
        >
          <ChevronLeft size={14} />
        </Button>
        <h2 className="text-sm font-medium">
          {longDate(month + "-01").replace(/^\d+\s/, "")}
        </h2>
        <Button
          size="icon"
          variant="ghost"
          aria-label="Next month"
          disabled={month >= today.slice(0, 7)}
          onClick={() => move(1)}
        >
          <ChevronRight size={14} />
        </Button>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1 text-center">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
          <span key={i} className="pb-2 text-[10px] text-muted-foreground">
            {d}
          </span>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"empty" + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = month + "-" + String(i + 1).padStart(2, "0");
          const has = entries.some((e) => e.date === key);
          return (
            <button
              key={key}
              disabled={key > today}
              aria-label={longDate(key) + (has ? ", has entry" : "")}
              aria-pressed={key === date}
              onClick={() => onNavigate(key)}
              className={cn(
                "relative aspect-square min-w-0 rounded-md text-xs disabled:opacity-25 focus-visible:outline-2 focus-visible:outline-ring",
                key === date
                  ? "bg-primary text-primary-foreground"
                  : "hover:bg-accent",
              )}
            >
              {i + 1}
              {has && (
                <span className="absolute bottom-1 left-1/2 size-1 -translate-x-1/2 rounded-full bg-current" />
              )}
            </button>
          );
        })}
      </div>
      <section className="mt-8 border-t border-border pt-5">
        <h3 className="text-sm font-medium">On this day</h3>
        {memoryEntries.length ? (
          memoryEntries.map((e) => (
            <button
              key={e.date + e.collectionId}
              onClick={() => onNavigate(e.date, e.collectionId)}
              className="mt-3 block w-full rounded-lg p-2 text-left text-sm hover:bg-accent"
            >
              {e.title || "Untitled entry"}
              <span className="mt-1 block text-xs text-muted-foreground">
                {longDate(e.date)}
              </span>
            </button>
          ))
        ) : (
          <p className="mt-3 text-xs leading-relaxed text-muted-foreground">
            Older entries from this date will appear here.
          </p>
        )}
      </section>
    </>
  );
}
