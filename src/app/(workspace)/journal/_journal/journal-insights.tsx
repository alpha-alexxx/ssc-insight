import { useRef, useState } from "react";
import { MOODS, emptyJournalFilters } from "@/features/journal/core";
import { shiftDay } from "@/features/journal/dates";
import { shortDate } from "@/platform/format";
import { Face } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";
import { Calendar } from "./journal-calendar";
import { Heading } from "./journal-controls";

/** Journal trends for the selected 30- or 90-day window. */
export function Insights() {
  const { select, setFilters, go, range, choose, today, trends } = useJournal();
  const {
    days,
    ratedDays,
    factorComparisons: factors,
    moodCounts,
    wordCount: words,
    average,
    activity,
  } = trends!;
  const dates = activity.length;
  const [hover, report] = useState("");
  const [activeIndex, setActiveIndex] = useState(() => Math.max(0, range - 1));
  const barRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const points = Array.from({ length: range }, (_, index) => {
    const date = shiftDay(today, index - range + 1);
    return { date, rating: days.find((item) => item.date === date)?.rating };
  });
  const clampedActive = Math.min(activeIndex, Math.max(0, points.length - 1));

  const moveTrendFocus = (next: number) => {
    const bounded = Math.max(0, Math.min(points.length - 1, next));
    setActiveIndex(bounded);
    const bar = barRefs.current[bounded];
    bar?.focus();
    bar?.scrollIntoView({ block: "nearest", inline: "nearest" });
  };

  return (
    <div className="insights">
      <div className="page-title">
        <h1>Insights</h1>
        <div className="chips">
          {[30, 90].map((span) => (
            <button
              key={span}
              type="button"
              aria-pressed={range === span}
              onClick={() => {
                choose(span);
                setActiveIndex(span - 1);
                report("");
              }}
            >
              {span} days
            </button>
          ))}
        </div>
      </div>
      <div className="stack">
        <section className="paper">
          <div className="stats">
            {[
              ["Writing days", dates],
              ["Words", words.toLocaleString("en-IN")],
              ["Rated days", ratedDays],
              ["Average rating", average === null ? "—" : `${average.toFixed(1)} / 10`],
            ].map(([label, value]) => (
              <div key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <Heading icon="chartLine" action={<small role="status">{hover || "0–10 scale"}</small>}>
            Daily ratings
          </Heading>
          <div
            className="trend"
            role="group"
            aria-label={`Daily ratings over ${range} days. Use Left and Right arrow keys to move between days.`}
            onMouseLeave={() => report("")}
          >
            {points.map(({ date, rating }, index) => {
              const label = `${shortDate(date)} · ${rating == null ? "Unrated" : `${rating}/10`}`;
              return (
                <button
                  key={date}
                  ref={(el) => {
                    barRefs.current[index] = el;
                  }}
                  type="button"
                  tabIndex={index === clampedActive ? 0 : -1}
                  title={label}
                  aria-label={label}
                  onClick={() => select(date)}
                  onFocus={() => {
                    setActiveIndex(index);
                    report(label);
                  }}
                  onBlur={() => report("")}
                  onMouseEnter={() => report(label)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowRight") {
                      event.preventDefault();
                      moveTrendFocus(index + 1);
                    } else if (event.key === "ArrowLeft") {
                      event.preventDefault();
                      moveTrendFocus(index - 1);
                    } else if (event.key === "Home") {
                      event.preventDefault();
                      moveTrendFocus(0);
                    } else if (event.key === "End") {
                      event.preventDefault();
                      moveTrendFocus(points.length - 1);
                    }
                  }}
                >
                  {rating == null ? <span>·</span> : <i style={{ height: `${rating * 10}%` }} />}
                </button>
              );
            })}
          </div>
          <div className="between mt-2">
            <small>{shortDate(points[0].date)}</small>
            <small>· Unrated</small>
            <small>{shortDate(today)}</small>
          </div>
        </section>
        <div className="columns">
          <div className="stack">
            <section className="paper">
              <Heading icon="smile">Mood distribution</Heading>
              <div className="mood-counts">
                {MOODS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title="See all entries with this mood"
                    onClick={() => {
                      setFilters({ ...emptyJournalFilters, mood: item.id });
                      go("timeline");
                    }}
                  >
                    <Face mood={item.id} size={24} />
                    {item.label}
                    <b>{moodCounts[item.id] ?? 0}</b>
                  </button>
                ))}
              </div>
            </section>
            <section className="paper">
              <Heading icon="compare">Average day ratings</Heading>
              {factors.map((item) => (
                <div className="comparison" key={item.factor}>
                  <b>{item.factor}</b>
                  <span>
                    With · {item.taggedDays} days <b>{item.taggedAverage.toFixed(1)}</b>
                  </span>
                  <span>
                    Without · {item.untaggedDays} days <b>{item.untaggedAverage.toFixed(1)}</b>
                  </span>
                </div>
              ))}
              <p className="subtle mt-3">
                Each comparison needs at least three rated days in both groups. Many things can
                influence a rating.
              </p>
            </section>
          </div>
          <Calendar />
        </div>
      </div>
    </div>
  );
}
