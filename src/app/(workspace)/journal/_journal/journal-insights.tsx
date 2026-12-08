"use client";

import { Button } from "@/components/button";
import { TrendChart } from "@/components/trend-chart";
import { ActivityHeatmap } from "@/components/activity-heatmap";
import { addIsoDays } from "@/lib/plan/view-model";
import { MOODS, type JournalSummary } from "@/lib/journal/core";
import styles from "./journal.module.css";

export function JournalInsights({ summary, range, today, onRange, onNavigate, error, onRetry }: {
  summary?: JournalSummary; range: number; today: string;
  onRange: (range: number) => void; onNavigate: (date: string) => void;
  error: boolean; onRetry: () => void;
}) {
  const dates = Array.from({ length: range }, (_, i) => addIsoDays(today, i - range + 1));
  const byDate = new Map(summary?.days.map(day => [day.date, day]) ?? []);
  return <div className={styles.insights}>
    <div className={styles.insightsHeader}>
      <div><h2>Your days, over time</h2><p>A record of what you chose to share with yourself.</p></div>
      <div className={styles.ranges} role="group" aria-label="Journal history range">
        {[30, 90, 365].map(value => <button type="button" key={value} aria-pressed={range === value} onClick={() => onRange(value)}>{value === 365 ? "Year" : `${value} days`}</button>)}
      </div>
    </div>
    {error && <div role="alert" className={styles.readError}>Your insights could not be updated. <Button variant="ghost" size="sm" onClick={onRetry}>Retry</Button></div>}
    {summary ? <>
      <div className={styles.insightsGrid}>
        <section className={styles.trend} aria-labelledby="rating-history">
          <div className={styles.sectionHeading}><h3 id="rating-history">Day ratings</h3><span>{summary.ratedDays} rated days</span></div>
          <p className={styles.average}>{summary.average === null ? "No ratings yet" : <><strong>{summary.average.toFixed(1)}</strong><span> / 10 average</span></>}</p>
          <TrendChart label="Daily ratings from 0 to 10; missing days are not rated" buckets={dates.map(date => Date.parse(`${date}T00:00:00+05:30`))}
            values={dates.map(date => byDate.get(date)?.rating ?? 0)} missing={dates.map(date => byDate.get(date)?.rating == null)} fixedMax={10} unit="out of 10" locale="en-IN"/>
          <p className={styles.chartCaption}>Gaps mean not recorded. Zero is a real rating.</p>
        </section>
        <section className={styles.moodHistory} aria-labelledby="mood-history">
          <div className={styles.sectionHeading}><h3 id="mood-history">Feelings you recorded</h3></div>
          <p className={styles.chartCaption}>Each feeling, counted as it was.</p>
          <ul className={styles.moodBars}>{MOODS.map(mood => {
            const count = summary.moodCounts[mood.id] ?? 0;
            const highest = Math.max(1, ...Object.values(summary.moodCounts));
            return <li key={mood.id}><span><span aria-hidden="true">{mood.emoji}</span> {mood.label}</span>
              <span className={styles.moodBar} aria-hidden="true"><span style={{ width: `${count / highest * 100}%` }}/></span>
              <span className="tabular-nums" aria-label={`${count} days`}>{count}</span></li>;
          })}</ul>
        </section>
      </div>
      <section className={styles.calendarSection}>
        <ActivityHeatmap title="Your journaling calendar" description="A mark means you saved an entry. Select a day to open it."
          data={summary.days.map(day => ({ date: day.date, value: 1 }))} end={today} weeks={Math.ceil(range / 7)} thresholds={[1,1,1,1]}
          unit={{ one: "entry", other: "entries" }} locales="en-IN" onDayClick={day => onNavigate(day.date)}/>
      </section>
    </> : !error && <div role="status" className={styles.insightsLoading}><div/><div/>Loading your insights…</div>}
  </div>;
}
