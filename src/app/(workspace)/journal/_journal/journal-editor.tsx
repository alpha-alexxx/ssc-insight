"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { api } from "@/lib/api-client";
import { Button } from "@/components/button";
import { Textarea } from "@/components/textarea";
import { Slider } from "@/components/slider";
import { Icon } from "@/components/icon";
import { addIsoDays } from "@/lib/plan/view-model";
import {
  EMPTY_JOURNAL,
  type JournalContent,
  type JournalDay,
  type JournalEntry,
  type JournalQuestion,
} from "@/lib/journal/core";
import { JournalSaveQueue } from "@/lib/journal/save-queue";
import { MoodPicker } from "./mood-picker";
import { WritingEditor } from "./writing-editor";
import { longDate, weekdayDate } from "@/lib/format";
import styles from "./journal.module.css";

export function JournalEditor({
  day,
  today,
  onSaved,
  onGuardChange,
  onNavigate,
  rail,
}: {
  day: JournalDay;
  today: string;
  onSaved: () => void;
  onGuardChange: (guard: (() => boolean) | null) => void;
  onNavigate: (date: string) => void;
  rail: ReactNode;
}) {
  const [draft, setDraft] = useState<JournalContent>(() =>
    day.entry
      ? {
          thoughts: day.entry.thoughts,
          answer: day.entry.answer,
          mood: day.entry.mood,
          rating: day.entry.rating,
        }
      : { ...EMPTY_JOURNAL },
  );
  const [queue] = useState(
    () =>
      new JournalSaveQueue(
        draft,
        day.entry?.version ?? 0,
        async (content, version) => {
          const entry = await api<JournalEntry | null>("/api/journal", {
            method: "PUT",
            body: JSON.stringify({ ...content, date: day.date, version }),
          });
          onSaved();
          return entry;
        },
      ),
  );
  const state = useSyncExternalStore(
    queue.subscribe,
    queue.snapshot,
    queue.snapshot,
  );
  const [question, setQuestion] = useState<JournalQuestion | null>(
    day.question,
  );
  const [questionState, setQuestionState] = useState(
    day.question ? "" : "Finding a question…",
  );
  const [letter, setLetter] = useState("");
  const [opensOn, setOpensOn] = useState(addIsoDays(today, 30));
  const [sealed, setSealed] = useState(!!day.capsule);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [deleted, setDeleted] = useState(false);
  const draftRef = useRef({ draft, letter });

  useEffect(() => {
    draftRef.current = { draft, letter };
  }, [draft, letter]);

  useEffect(() => {
    if (day.question) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const assign = async () => {
      try {
        const result = await api<{
          question: JournalQuestion | null;
          pending: boolean;
          exhausted: boolean;
        }>("/api/journal/question", {
          method: "POST",
          body: JSON.stringify({ date: day.date }),
        });
        if (!alive) return;
        if (result.pending) {
          timer = setTimeout(() => void assign(), 10_000);
          return;
        }
        setQuestion(result.question);
        setQuestionState(
          result.exhausted
            ? "You have explored every available question this year. There is still room for your own thoughts."
            : "",
        );
      } catch {
        if (alive) {
          setQuestionState(
            "The daily question could not be loaded. Your writing is still available.",
          );
        }
      }
    };
    void assign();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [day.date, day.question]);

  useEffect(() => {
    if (!state.dirty || state.status === "conflict" || state.status === "error")
      return;
    const timer = setTimeout(() => void queue.flush(), 2000);
    return () => clearTimeout(timer);
  }, [draft, queue, state.dirty, state.status]);

  useEffect(() => {
    const unsaved = () =>
      queue.snapshot().dirty || !!draftRef.current.letter.trim();
    const leave = () =>
      !unsaved() ||
      window.confirm(
        "You have unsaved journal writing or an unsealed letter. Leave this page and discard it?",
      );
    const before = (event: BeforeUnloadEvent) => {
      if (unsaved()) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    const link = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest?.("a");
      if (
        !anchor ||
        !anchor.href ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        event.ctrlKey ||
        event.metaKey
      )
        return;
      if (new URL(anchor.href).href === location.href) return;
      if (!leave()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    const navigation = (event: Event) => {
      if (!leave()) event.preventDefault();
    };
    window.addEventListener("ssc:before-navigation", navigation);
    onGuardChange(leave);
    window.addEventListener("beforeunload", before);
    document.addEventListener("click", link, true);
    return () => {
      window.removeEventListener("ssc:before-navigation", navigation);
      onGuardChange(null);
      window.removeEventListener("beforeunload", before);
      document.removeEventListener("click", link, true);
    };
  }, [queue, onGuardChange]);

  const edit = (change: Partial<JournalContent>) => {
    const next = { ...draft, ...change };
    setDraft(next);
    queue.edit(next);
  };

  const seal = async () => {
    setBusy(true);
    setMessage("");
    try {
      if (!(await queue.flush())) return;
      await api("/api/journal/capsules", {
        method: "POST",
        body: JSON.stringify({ date: day.date, opensOn, letter }),
      });
      setSealed(true);
      setLetter("");
      setMessage(
        "Your letter is sealed. It will wait until its opening date.",
      );
      onSaved();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Your letter could not be sealed. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "Move this daily entry to Trash? It can be restored for 15 days. Its letter is kept separately.",
      )
    )
      return;
    setBusy(true);
    setMessage("");
    try {
      if (!(await queue.flush())) return;
      await api("/api/journal", {
        method: "DELETE",
        body: JSON.stringify({
          date: day.date,
          version: queue.snapshot().version,
        }),
      });
      setDeleted(true);
      onSaved();
    } catch {
      setMessage(
        "The entry could not be moved. Reload if it changed in another tab.",
      );
    } finally {
      setBusy(false);
    }
  };

  if (day.trashed || deleted) {
    return (
      <div className={styles.writingLayout}>
        <div className={styles.sheetColumn}>
          <div className={styles.trashedCard}>
            <span className={styles.capsuleIconBadge}>
              <Icon name="book" size={18} />
            </span>
            <h2>This page is in Trash</h2>
            <p>
              Restore it within 15 days to keep writing. Its daily question
              stays the same.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Link
                href="/trash"
                className="inline-flex h-8 items-center rounded-lg border border-border bg-secondary px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent"
              >
                Open Trash
              </Link>
              {day.date !== today && (
                <button
                  type="button"
                  className={styles.textAction}
                  onClick={() => onNavigate(today)}
                >
                  Back to today
                </button>
              )}
            </div>
          </div>
        </div>
        <div className={styles.dossierColumn}>{rail}</div>
      </div>
    );
  }

  const saveLabel =
    state.status === "saving"
      ? "Saving…"
      : state.status === "saved"
        ? state.version
          ? "Saved"
          : "Ready to write"
        : state.status === "unsaved"
          ? "Unsaved"
          : state.status === "conflict"
            ? "Conflicting edit"
            : "Not saved";

  return (
    <div className={styles.writingLayout}>
      <div className={styles.sheetColumn}>
        <article className={styles.paperSheet}>
          <header className={styles.sheetHeader}>
            <div className={styles.sheetDateCluster}>
              <div className={styles.dateline}>
                <h2>{day.date === today ? "Today" : longDate(day.date)}</h2>
                <p>{weekdayDate(day.date)}</p>
              </div>
              <div className={styles.stepperGroup} role="group" aria-label="Change journal day">
                <button
                  type="button"
                  className={styles.stepperBtn}
                  aria-label="Previous day"
                  onClick={() => onNavigate(addIsoDays(day.date, -1))}
                >
                  <Icon name="chevronLeft" size={15} />
                </button>
                {day.date !== today && (
                  <button
                    type="button"
                    className={styles.todayChip}
                    onClick={() => onNavigate(today)}
                  >
                    Today
                  </button>
                )}
                <button
                  type="button"
                  className={styles.stepperBtn}
                  aria-label="Next day"
                  disabled={day.date >= today}
                  onClick={() => onNavigate(addIsoDays(day.date, 1))}
                >
                  <Icon name="chevronRight" size={15} />
                </button>
              </div>
            </div>

            <div className={styles.saveControls}>
              <span
                role="status"
                className={styles.savePill}
                data-state={state.status === "saved" && !state.version ? "idle" : state.status}
              >
                <span className={styles.stateDot} aria-hidden="true" />
                {saveLabel}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={
                  busy ||
                  state.status === "saving" ||
                  state.status === "conflict" ||
                  !state.dirty
                }
                icon={<Icon name="save" size={14} />}
                onClick={() => void queue.flush()}
              >
                {state.status === "error" ? "Retry save" : "Save now"}
              </Button>
            </div>
          </header>

          {state.error && (
            <div role="alert" className={styles.conflictBanner}>
              <p>{state.error}</p>
              {state.status === "conflict" && (
                <div className={styles.conflictActions}>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() =>
                      void navigator.clipboard
                        .writeText(JSON.stringify(draftRef.current.draft, null, 2))
                        .then(() =>
                          setMessage(
                            "Draft copied. Keep it somewhere private before reloading.",
                          ),
                        )
                        .catch(() =>
                          setMessage(
                            "Copy was unavailable. Select and copy your writing manually.",
                          ),
                        )
                    }
                  >
                    Copy my draft
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (
                        window.confirm(
                          "Reload and discard this draft? Copy it first.",
                        )
                      ) {
                        location.reload();
                      }
                    }}
                  >
                    Reload saved version
                  </Button>
                </div>
              )}
            </div>
          )}

          <WritingEditor
            value={draft.thoughts}
            onChange={(thoughts) => edit({ thoughts })}
            disabled={busy}
          />
        </article>

        <section className={styles.capsuleCard} aria-label="Letter to future you">
          {sealed ? (
            <div className={styles.capsuleSealed}>
              <span className={styles.capsuleIconBadge}>
                <Icon name="lock" size={16} />
              </span>
              <div>
                <h3 className="text-sm font-medium text-foreground">
                  A letter is sealed for this day
                </h3>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  It will be ready in Your letters when its opening date
                  arrives.
                </p>
              </div>
            </div>
          ) : (
            <details>
              <summary className={styles.capsuleSummary}>
                <span className={styles.capsuleSummaryLead}>
                  <span className={styles.capsuleIconBadge}>
                    <Icon name="mail" size={16} />
                  </span>
                  <span>
                    <span className="block text-sm font-medium text-foreground">
                      A letter to future you
                    </span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">
                      Write now. Open on a future date.
                    </span>
                  </span>
                </span>
                <span className={styles.capsuleChevron} aria-hidden="true">
                  <Icon name="chevronDown" size={16} />
                </span>
              </summary>
              <div className={styles.capsuleBody}>
                <Textarea
                  label="Your private letter"
                  value={letter}
                  onValueChange={setLetter}
                  minRows={4}
                  maxRows={12}
                  maxLength={10_000}
                  placeholder="Write something you want your future self to remember…"
                />
                <div className={styles.capsuleRow}>
                  <div className={styles.capsuleDateField}>
                    <label htmlFor="capsule-date">Open on · IST</label>
                    <input
                      id="capsule-date"
                      type="date"
                      min={addIsoDays(today, 1)}
                      value={opensOn}
                      onChange={(e) => setOpensOn(e.target.value)}
                      className={styles.dateInput}
                    />
                  </div>
                  <Button
                    disabled={busy || !letter.trim() || opensOn <= today}
                    icon={<Icon name="lock" size={14} />}
                    onClick={() => void seal()}
                  >
                    {busy ? "Sealing…" : "Seal letter"}
                  </Button>
                </div>
                <p className={styles.capsuleHint}>
                  Sealing is final: you can delete a letter, but you cannot read
                  or edit it before its date. Save an entry first. An unsealed
                  draft stays only on this page.
                </p>
              </div>
            </details>
          )}
        </section>

        {message && (
          <p role="status" className={styles.statusMessage}>
            {message}
          </p>
        )}

        {state.version > 0 && (
          <div className={styles.entryFooter}>
            <span>Account-encrypted. Your writing is never sent to AI.</span>
            <button
              type="button"
              disabled={busy || state.status === "saving"}
              className={styles.dangerAction}
              onClick={() => void remove()}
            >
              <Icon name="trash" size={13} />
              <span>Move entry to Trash</span>
            </button>
          </div>
        )}
      </div>

      <div className={styles.dossierColumn}>
        <section className={styles.dossierCard} aria-labelledby="daily-check-in">
          <div className={styles.cardHeader}>
            <h3 id="daily-check-in">Daily check-in</h3>
            <span className={styles.metaPill}>Optional</span>
          </div>
          <MoodPicker
            value={draft.mood}
            onChange={(mood) => edit({ mood })}
            disabled={busy}
          />
          <div className={styles.ratingBlock}>
            <div className={styles.ratingHeading}>
              <h4 id="day-rating">How was your day?</h4>
              <span
                className={styles.ratingValue}
                data-unset={draft.rating === null}
              >
                {draft.rating === null ? "Not rated" : `${draft.rating} / 10`}
              </span>
              {draft.rating !== null && (
                <button
                  type="button"
                  disabled={busy}
                  className={styles.textAction}
                  onClick={() => edit({ rating: null })}
                >
                  Clear
                </button>
              )}
            </div>
            <div
              className={styles.ratingTrack}
              data-unset={draft.rating === null}
            >
              <Slider
                label={
                  draft.rating === null
                    ? "Day rating · not rated"
                    : "Day rating"
                }
                min={0}
                max={10}
                step={1}
                value={draft.rating ?? 5}
                onValueChange={(v) => edit({ rating: v[0] })}
                onValueCommit={(v) => {
                  if (draft.rating === null) edit({ rating: v[0] });
                }}
                format={(v) =>
                  draft.rating === null
                    ? "Not rated; choose a value from 0 to 10"
                    : `${v} out of 10`
                }
                disabled={busy}
              />
            </div>
            <div className={styles.ratingEnds}>
              <span>0 · Difficult</span>
              <span>10 · Wonderful</span>
            </div>
          </div>
        </section>

        <section
          className={styles.dossierCard}
          aria-labelledby="journal-question"
        >
          <div className={styles.cardHeader}>
            <h3 id="journal-question">A question for today</h3>
            {question && (
              <span className={styles.metaPill}>
                {question.source === "ai" ? "AI question" : "Library"}
              </span>
            )}
          </div>
          <p className={styles.questionText}>
            {question?.text ?? questionState}
          </p>
          <Textarea
            label="Your answer · optional"
            showCount={false}
            value={draft.answer}
            onValueChange={(answer) => edit({ answer })}
            minRows={3}
            maxRows={8}
            maxLength={4000}
            placeholder="Take a moment, if you’d like."
            textareaClassName="!text-[13.5px] !leading-6"
          />
        </section>

        {rail}
      </div>
    </div>
  );
}
