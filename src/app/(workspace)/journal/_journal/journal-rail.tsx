"use client";

import { useState } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { api } from "@/lib/api-client";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { longDate, shortDate } from "@/lib/format";
import {
  capsuleIsDue,
  type CapsuleSummary,
  type JournalSummary,
} from "@/lib/journal/core";
import styles from "./journal.module.css";

export function JournalRail({
  date,
  today,
  summary,
  onNavigate,
  onChange,
  error,
}: {
  date: string;
  today: string;
  summary?: JournalSummary;
  onNavigate: (date: string) => void;
  onChange: () => void;
  error: boolean;
}) {
  const mobile = useIsMobile();

  return (
    <aside className={styles.rail} aria-label="Dates and memories">
      <details open={!mobile} className={styles.railDisclosure}>
        <summary className={styles.railSummary}>
          <span>Dates &amp; letters</span>
          <span className={styles.railSummaryChevron} aria-hidden="true">
            <Icon name="chevronDown" size={16} />
          </span>
        </summary>
        <div className={styles.railContent}>
          <section className={styles.railSection}>
            <h3 className={styles.railTitle}>
              <Icon name="calendar" size={15} />
              <span>Find a day</span>
            </h3>
            <label htmlFor="journal-date" className={styles.dateLabel}>
              Journal date · IST
            </label>
            <input
              id="journal-date"
              className={styles.dateInput}
              type="date"
              value={date}
              max={today}
              onChange={(event) => {
                if (event.target.value) onNavigate(event.target.value);
              }}
            />
            {date !== today && (
              <button
                type="button"
                className={`${styles.textAction} mt-2`}
                onClick={() => onNavigate(today)}
              >
                Back to today
              </button>
            )}
          </section>

          <section className={styles.railSection}>
            <h3 className={styles.railTitle}>
              <Icon name="history" size={15} />
              <span>On this day</span>
            </h3>
            {summary?.memories.length ? (
              <div className={styles.memoryList}>
                {summary.memories.map((memory) => (
                  <button
                    type="button"
                    key={memory}
                    className={styles.memoryLink}
                    onClick={() => onNavigate(memory)}
                  >
                    <span>{longDate(memory)}</span>
                    <Icon name="chevronRight" size={14} />
                  </button>
                ))}
              </div>
            ) : (
              <p className={styles.railCaption}>
                {error
                  ? "Memories could not be loaded."
                  : "Your entries from previous years will appear here, ready when you are."}
              </p>
            )}
          </section>

          <section className={styles.railSection}>
            <h3 className={styles.railTitle}>
              <Icon name="mail" size={15} />
              <span>Your letters</span>
            </h3>
            {summary?.capsules.length ? (
              <div className={styles.capsuleList}>
                {summary.capsules.map((capsule) => (
                  <CapsuleReader
                    key={capsule.id}
                    capsule={capsule}
                    today={today}
                    onChange={onChange}
                  />
                ))}
              </div>
            ) : (
              <p className={styles.railCaption}>
                {error
                  ? "Letters could not be loaded."
                  : "A few words for another day. Seal a letter below your entry."}
              </p>
            )}
          </section>

          <p className={styles.railNote}>
            No streaks. No catching up.
            <br />
            This space moves at your pace.
          </p>
        </div>
      </details>
    </aside>
  );
}

function CapsuleReader({
  capsule,
  today,
  onChange,
}: {
  capsule: CapsuleSummary;
  today: string;
  onChange: () => void;
}) {
  const [letter, setLetter] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const due = capsuleIsDue(capsule.opensOn, today);

  const open = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api<{ letter: string }>("/api/journal/capsules", {
        method: "PUT",
        body: JSON.stringify({ id: capsule.id }),
      });
      setLetter(result.letter);
      onChange();
    } catch {
      setError("The letter could not be opened. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (
      !window.confirm(
        "Move this letter to Trash? You can restore it for 15 days.",
      )
    )
      return;
    setBusy(true);
    try {
      await api("/api/journal/capsules", {
        method: "DELETE",
        body: JSON.stringify({ id: capsule.id }),
      });
      setLetter(null);
      onChange();
    } catch {
      setError("The letter could not be moved. Please retry.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.capsuleItem}>
      <div className={styles.capsuleItemHead}>
        <p className={styles.capsuleItemDate}>
          From {shortDate(capsule.date)}
        </p>
        <span className={styles.capsuleBadge} data-due={due}>
          {due ? "Ready to open" : `Opens ${shortDate(capsule.opensOn)}`}
        </span>
      </div>
      {!due && (
        <p className="mt-1 text-[11px] text-muted-foreground">
          Sealed until {longDate(capsule.opensOn)}
        </p>
      )}
      {letter !== null && (
        <p className={styles.capsuleLetterBody}>{letter}</p>
      )}
      <div className={styles.capsuleItemActions}>
        {due ? (
          <Button
            size="xs"
            variant="secondary"
            disabled={busy}
            onClick={() => (letter === null ? void open() : setLetter(null))}
          >
            {letter === null ? "Open letter" : "Close letter"}
          </Button>
        ) : (
          <span />
        )}
        <button
          type="button"
          disabled={busy}
          className={styles.dangerAction}
          onClick={() => void remove()}
        >
          Move to Trash
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
