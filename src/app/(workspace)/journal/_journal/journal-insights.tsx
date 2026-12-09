"use client";

import { Button } from "@/components/button";
import { SegmentedControl } from "@/components/segmented-control";
import { Skeleton } from "@/components/skeleton";
import { TrendChart } from "@/components/trend-chart";
import { ActivityHeatmap } from "@/components/activity-heatmap";
import { addIsoDays } from "@/lib/plan/view-model";
import { MOODS, type JournalSummary } from "@/lib/journal/core";
import styles from "./journal.module.css";

const RANGE_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "365", label: "Year" },
];

export function JournalInsights({
  summary,
  range,
  today,
  onRange,
  onNavigate,
  error,
  onRetry,
}: {
  summary?: JournalSummary;
  range: number;
  today: string;
  onRange: (range: number) => void;
  onNavigate: (date: string) => void;
  error: boolean;
  onRetry: () => void;
}) {
  const dates = Array.from({ length: range }, (_, i) =>
    addIsoDays(today, i - range + 1),
  );
  const byDate = new Map(summary?.days.map((day) => [day.date, day]) ?? []);

  const topMood = summary
    ? MOODS.reduce<{
        mood: (typeof MOODS)[number];
        count: number;
      } | null>((best, mood) => {
        const count = summary.moodCounts[mood.id] ?? 0;
        if (count === 0) return best;
        if (!best || count > best.count) return { mood, count };
        return best;
      }, null)
    : null;

  const rangeLabel = range === 365 ? "Last 365 days" : `Last ${range} days`;

  return (
    <div className={styles.insights}>
      <div className={styles.insightsHeader}>
        <div>
          <h2>Your days, over time</h2>
          <p>A record of what you chose to share with yourself.</p>
        </div>
        <SegmentedControl
          label="Journal history range"
          size="sm"
          radius="rounded"
          options={RANGE_OPTIONS}
          value={String(range)}
          onValueChange={(next) => onRange(Number(next))}
        />
      </div>

      {error && (
        <div role="alert" className={styles.readError}>
          <span>Your insights could not be updated.</span>{" "}
          <Button variant="secondary" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </div>
      )}

      {summary ? (
        <>
          <div className={styles.readingsStrip}>
            <div className={styles.readingCell}>
              <div className={styles.readingLabel}>Average rating</div>
              <div className={styles.readingValue}>
                {summary.average === null ? (
                  <span>—</span>
                ) : (
                  <>
                    <span>{summary.average.toFixed(1)}</span>
                    <span className={styles.readingUnit}>/ 10</span>
                  </>
                )}
              </div>
              <div className={styles.readingSub}>
                {summary.ratedDays === 0
                  ? "No ratings recorded"
                  : `${summary.ratedDays} rated ${summary.ratedDays === 1 ? "day" : "days"}`}
              </div>
            </div>

            <div className={styles.readingCell}>
              <div className={styles.readingLabel}>Days recorded</div>
              <div className={styles.readingValue}>
                <span>{summary.days.length}</span>
                <span className={styles.readingUnit}>
                  {summary.days.length === 1 ? "entry" : "entries"}
                </span>
              </div>
              <div className={styles.readingSub}>{rangeLabel}</div>
            </div>

            <div className={styles.readingCell}>
              <div className={styles.readingLabel}>Most frequent feeling</div>
              <div className={styles.readingValue}>
                {topMood ? (
                  <>
                    <span aria-hidden="true">{topMood.mood.emoji}</span>
                    <span>{topMood.mood.label}</span>
                  </>
                ) : (
                  <span>—</span>
                )}
              </div>
              <div className={styles.readingSub}>
                {topMood
                  ? `${topMood.count} ${topMood.count === 1 ? "day" : "days"} in this period`
                  : "No feelings recorded yet"}
              </div>
            </div>
          </div>

          <div className={styles.insightsGrid}>
            <section
              className={styles.insightCard}
              aria-labelledby="rating-history"
            >
              <div className={styles.cardHeader}>
                <h3 id="rating-history">Day ratings</h3>
                <span className={styles.metaPill}>
                  {summary.ratedDays} rated
                </span>
              </div>
              <div className={styles.chartWrap}>
                <TrendChart
                  label="Daily ratings from 0 to 10; missing days are not rated"
                  buckets={dates.map((date) =>
                    Date.parse(`${date}T00:00:00+05:30`),
                  )}
                  values={dates.map((date) => byDate.get(date)?.rating ?? 0)}
                  missing={dates.map(
                    (date) => byDate.get(date)?.rating == null,
                  )}
                  fixedMax={10}
                  unit="out of 10"
                  locale="en-IN"
                />
              </div>
              <p className={styles.chartCaption}>
                Gaps mean not recorded. Zero is a real rating.
              </p>
            </section>

            <section
              className={styles.insightCard}
              aria-labelledby="mood-history"
            >
              <div className={styles.cardHeader}>
                <h3 id="mood-history">Feelings you recorded</h3>
              </div>
              <p className={styles.chartCaption}>
                Each feeling, counted as it was.
              </p>
              <ul className={styles.moodBars}>
                {MOODS.map((mood) => {
                  const count = summary.moodCounts[mood.id] ?? 0;
                  const highest = Math.max(
                    1,
                    ...Object.values(summary.moodCounts),
                  );
                  return (
                    <li key={mood.id}>
                      <span className={styles.moodBarLabel}>
                        <span aria-hidden="true">{mood.emoji}</span>
                        <span>{mood.label}</span>
                      </span>
                      <span className={styles.moodBar} aria-hidden="true">
                        <span
                          style={{ width: `${(count / highest) * 100}%` }}
                        />
                      </span>
                      <span
                        className={styles.moodBarCount}
                        aria-label={`${count} days`}
                      >
                        {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          </div>

          <section className={styles.calendarSection}>
            <ActivityHeatmap
              title="Your journaling calendar"
              description="A mark means you saved an entry. Select a day to open it."
              data={summary.days.map((day) => ({ date: day.date, value: 1 }))}
              end={today}
              weeks={Math.ceil(range / 7)}
              thresholds={[1, 1, 1, 1]}
              unit={{ one: "entry", other: "entries" }}
              locales="en-IN"
              onDayClick={(day) => onNavigate(day.date)}
            />
          </section>
        </>
      ) : (
        !error && (
          <div role="status" className={styles.insightsLoading}>
            <Skeleton height={102} />
            <div className={styles.insightsGrid}>
              <Skeleton height={260} />
              <Skeleton height={260} />
            </div>
            <Skeleton height={190} />
          </div>
        )
      )}
    </div>
  );
}
