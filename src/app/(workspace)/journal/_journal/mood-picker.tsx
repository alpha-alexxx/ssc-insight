"use client";

// Single-choice adaptation of Hairline UI Reactions (MIT): system emoji swell
// on selection; social counts and multi-reaction gestures are deliberately removed.
import { useId } from "react";
import { MOODS, type JournalContent } from "@/lib/journal/core";
import { useInteractionReducedMotion } from "@/components/ui-interaction-motion";
import styles from "./journal.module.css";

export function MoodPicker({
  value,
  onChange,
  disabled,
}: {
  value: JournalContent["mood"];
  onChange: (mood: JournalContent["mood"]) => void;
  disabled?: boolean;
}) {
  const reduced = useInteractionReducedMotion();
  const name = useId();

  return (
    <fieldset disabled={disabled} className={styles.moodField}>
      <legend className="sr-only">How are you feeling?</legend>
      <div className={styles.moodLegendRow}>
        <span className={styles.moodLegend} aria-hidden="true">
          How are you feeling?
        </span>
        {value !== null && (
          <button
            type="button"
            disabled={disabled}
            className={styles.textAction}
            onClick={() => onChange(null)}
          >
            Clear
          </button>
        )}
      </div>
      <div className={styles.moods}>
        {MOODS.map((mood) => (
          <label key={mood.id} className={styles.moodChoice}>
            <input
              type="radio"
              className={styles.moodInput}
              name={name}
              value={mood.id}
              checked={value === mood.id}
              onChange={() => onChange(mood.id)}
            />
            <span className={styles.moodFace} data-selected={value === mood.id}>
              <span
                aria-hidden="true"
                className={styles.emoji}
                style={{
                  transform:
                    value === mood.id
                      ? "translateY(-1px) scale(1.08)"
                      : undefined,
                  transition: reduced
                    ? "none"
                    : "transform 180ms cubic-bezier(.16,1,.3,1)",
                }}
              >
                {mood.emoji}
              </span>
              <span>{mood.label}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
