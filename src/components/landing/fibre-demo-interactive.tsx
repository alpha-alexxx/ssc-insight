"use client";
import { Fragment, useMemo, useState, useRef } from "react";
import { Panel } from "@/features/analytics/client/dashboard-panels";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { TrendChart } from "@/components/ui/trend-chart";
import {
  SUBJECTS,
  subjectStats,
  totals,
  type AnalyticsAttempt,
  type DashboardScope,
} from "@/features/attempts/domain";

import { shortDate } from "@/platform/format";
import {
  DEMO_TARGET,
  demoAnalytics,
  demoAttempts,
  demoPlanStats,
  toggleDemoItem,
} from "./fibre-demo-model";
import type { LandingPlanData } from "./plan-facts";
import styles from "./fibre-journey.module.css";

import type { DemoView } from "./fibre-demo";
const views = [
  { value: "results", label: "Mock results" },
  { value: "performance", label: "Performance" },
  { value: "plan", label: "Study plan" },
];
const scopes = [
  { value: "full", label: "Full" },
  { value: "subject", label: "Subject" },
  { value: "sectional", label: "Sectional" },
  { value: "all", label: "All" },
];
export default function InteractiveDemo({
  attempts,
  view,
  setView,
  plan,
}: {
  view: DemoView;
  setView: (view: DemoView) => void;
  attempts: readonly AnalyticsAttempt[];
  plan: LandingPlanData;
}) {
  const [type, setType] = useState("all");
  const [platform, setPlatform] = useState("all");
  const [scope, setScope] = useState<DashboardScope>("full");
  const [from, setFrom] = useState("");
  const [done, setDone] = useState<string[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const rows = useMemo(
    () => demoAttempts(attempts, { type, platform: platform === "all" ? [] : [platform] }),
    [attempts, type, platform],
  );
  const analytics = useMemo(() => demoAnalytics(attempts, scope, from), [attempts, scope, from]);
  const series = [...new Set(analytics.trend.points.map((p) => p.seriesId))];
  const stats = demoPlanStats(plan, done);

  const reset = () => {
    setType("all");
    setPlatform("all");
    setScope("full");
    setFrom("");
    setDone([]);
    setSelected(null);
  };
  const changeView = (value: string) => {
    setView(value as DemoView);
  };
  return (
    <div className={styles.workspaceShell} data-demo="interactive">
      <aside className={styles.workspaceSidebar}>
        <strong className={styles.workspaceBrand}>
          SSC <span>Insight</span>
        </strong>
        <span className={styles.sampleLabel}>Sample workspace</span>
        <nav className={styles.workspaceNav} aria-label="Demo views">
          {views.map((item) => (
            <button
              key={item.value}
              aria-current={view === item.value ? "page" : undefined}
              onClick={() => {
                changeView(item.value);
                requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
              }}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <small>
          Your preparation,
          <br />
          with perspective.
        </small>
      </aside>
      <div className={styles.workspaceMain}>
        <header className={styles.workspaceHeader}>
          <span>Workspace / {views.find((item) => item.value === view)!.label}</span>
          <Button variant="ghost" size="sm" onClick={reset}>
            Reset demo
          </Button>
        </header>
        <div className={styles.mobileViews}>
          <SegmentedControl
            label="Demo view"
            options={views}
            value={view}
            onValueChange={changeView}
            block
          />
        </div>
        <div className={styles.workspaceInner}>
          <div className={styles.demoTitle}>
            <h3 ref={heading} tabIndex={-1}>
              {views.find((item) => item.value === view)!.label}
            </h3>
            <p>Try it freely. Changes stay here until you reload or reset.</p>
          </div>
          {view === "results" && (
            <>
              <div className={styles.demoFilters}>
                <label>
                  Mock type
                  <select
                    value={type}
                    onChange={(e) => {
                      setType(e.target.value);
                      setSelected(null);
                    }}
                  >
                    <option value="all">All mocks</option>
                    <option value="full">Full mocks</option>
                    <option value="subject">Subject mocks</option>
                    <option value="sectional">Sectional mocks</option>
                  </select>
                </label>
                <label>
                  Platform
                  <select
                    value={platform}
                    onChange={(e) => {
                      setPlatform(e.target.value);
                      setSelected(null);
                    }}
                  >
                    <option value="all">All platforms</option>
                    {[...new Set(attempts.map((a) => a.platform))].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <span role="status">{rows.length} saved sample attempts</span>
              </div>
              <Panel title="Your mock history" dense>
                <div className={styles.attemptRows}>
                  {rows.map((a) => {
                    const t = totals(a);
                    const attempt = selected === a.id ? a : null;
                    return (
                      <Fragment key={a.id}>
                        <button
                          onClick={() => setSelected(selected === a.id ? null : a.id)}
                          aria-expanded={selected === a.id}
                          aria-controls={selected === a.id ? "demo-attempt-detail" : undefined}
                        >
                          <span>
                            <strong>{a.name}</strong>
                            <small>
                              {shortDate(a.completedAt)} · {a.platform}
                            </small>
                          </span>
                          <span>
                            {t.score} / {t.maxScore}
                            <small>
                              {t.percentage.toFixed(1)}% · {a.type}
                            </small>
                          </span>
                          <span aria-hidden="true">⌄</span>
                        </button>
                        {attempt && (
                          <div
                            id="demo-attempt-detail"
                            className={styles.attemptDetail}
                            role="region"
                            aria-label={"Breakdown of " + attempt.name}
                          >
                            <h4>{attempt.name}</h4>
                            <p>Subject results · marks follow this attempt’s marking pattern.</p>
                            <div className={styles.tableWrap}>
                              <table>
                                <caption className="sr-only">
                                  Subject score and answer counts
                                </caption>
                                <thead>
                                  <tr>
                                    <th>Subject</th>
                                    <th>Score</th>
                                    <th>Correct</th>
                                    <th>Incorrect</th>
                                    <th>Skipped</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {attempt.subjects.map((s) => {
                                    const t = subjectStats(s, attempt.marking);
                                    return (
                                      <tr key={s.subjectId}>
                                        <th>
                                          {SUBJECTS[s.subjectId].short}
                                          {s.qualifying ? " (qualifying)" : ""}
                                        </th>
                                        <td>
                                          {t.score} / {t.maxScore}
                                        </td>
                                        <td>{s.correct}</td>
                                        <td>{s.incorrect}</td>
                                        <td>{t.unattempted}</td>
                                      </tr>
                                    );
                                  })}
                                </tbody>
                              </table>
                            </div>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                document
                                  .querySelector<HTMLButtonElement>(
                                    '[aria-controls="demo-attempt-detail"]',
                                  )
                                  ?.focus();
                                setSelected(null);
                              }}
                            >
                              Close breakdown
                            </Button>
                          </div>
                        )}
                      </Fragment>
                    );
                  })}
                  {!rows.length && (
                    <p className={styles.empty}>No sample results match. Try another filter.</p>
                  )}
                </div>
              </Panel>
            </>
          )}
          {view === "performance" && (
            <>
              <div className={styles.demoFilters}>
                <SegmentedControl
                  label="Analytical scope"
                  options={scopes}
                  value={scope}
                  onValueChange={(v) => setScope(v as DashboardScope)}
                />
                <label>
                  Attempt date
                  <select value={from} onChange={(e) => setFrom(e.target.value)}>
                    <option value="">All sample dates</option>
                    <option value="2026-10-01">October onwards</option>
                    <option value="2026-10-20">20 October onwards</option>
                    <option value="2026-11-01">November onwards</option>
                  </select>
                </label>
              </div>
              <div className={styles.metrics}>
                <div>
                  <span>Analytical points</span>
                  <strong>{analytics.pointCount}</strong>
                </div>
                <div>
                  <span>Saved attempts</span>
                  <strong>{analytics.sourceAttemptCount}</strong>
                </div>
                <div>
                  <span>Average score</span>
                  <strong>
                    {analytics.summary.averagePercentage?.toFixed(1) ?? "—"}
                    {analytics.pointCount ? "%" : ""}
                  </strong>
                </div>
                <div>
                  <span>Accuracy</span>
                  <strong>
                    {analytics.summary.weightedAccuracy?.toFixed(1) ?? "—"}
                    {analytics.pointCount ? "%" : ""}
                  </strong>
                </div>
              </div>
              {!series.length ? (
                <p className={styles.empty}>
                  No sample results in this date range. Choose an earlier range.
                </p>
              ) : (
                <div className={styles.demoCharts}>
                  {series.map((id) => {
                    const points = analytics.trend.points.filter((p) => p.seriesId === id);
                    return (
                      <Panel
                        key={id}
                        title={points[0].seriesLabel}
                        description="Score percentage by attempt date"
                        dense
                      >
                        <div className={styles.demoChart}>
                          <TrendChart
                            buckets={points.map((p) => Date.parse(p.date))}
                            values={points.map((p) => p.percentage)}
                            interval="day"
                            kind="percent"
                            label={points[0].seriesLabel + " score percentage by attempt date"}
                            previous={
                              scope === "full"
                                ? points.map(() => analytics.target.percentage!)
                                : undefined
                            }
                            previousLabel="target"
                            note={(index) =>
                              points[index].name +
                              " · " +
                              points[index].score +
                              "/" +
                              points[index].maxScore +
                              " marks"
                            }
                          />
                          {scope === "full" && (
                            <p>
                              Sample target {analytics.target.marks} / {DEMO_TARGET.maxScore} marks
                              ({analytics.target.percentage?.toFixed(1)}%).
                            </p>
                          )}
                          <details>
                            <summary>View data</summary>
                            <div className={styles.tableWrap}>
                              <table>
                                <caption className="sr-only">Score percentages and marks</caption>
                                <thead>
                                  <tr>
                                    <th>Date</th>
                                    <th>Attempt</th>
                                    <th>Marks</th>
                                    <th>Score %</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {points.map((p) => (
                                    <tr key={p.key}>
                                      <td>{shortDate(p.date)}</td>
                                      <th>{p.name}</th>
                                      <td>
                                        {p.score}/{p.maxScore}
                                      </td>
                                      <td>{p.percentage.toFixed(1)}%</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </details>
                        </div>
                      </Panel>
                    );
                  })}
                </div>
              )}
              <p className={styles.demoNote}>
                Scopes are different readings of saved attempts. Subject and sectional projections
                do not inherit a parent’s percentile. A full-paper target applies only to full
                mocks.
              </p>
            </>
          )}
          {view === "plan" && (
            <>
              <div className={styles.planLead}>
                <div>
                  <span>
                    Day {plan.sampleDay.day} · {plan.sampleDay.phaseName}
                  </span>
                  <h4>Give today a direction.</h4>
                </div>
                <p role="status">
                  {stats.completed} / {stats.total} assignments complete
                  {stats.dayCompleted ? " · Day complete" : ""}
                </p>
              </div>
              <div className={styles.planColumns}>
                {[
                  {
                    title: "Assignments",
                    items: plan.sampleDay.tasks.map((t, i) => ({
                      key: "task-" + i,
                      label: t.name,
                      note: t.questions + " questions · " + t.marks + " marks",
                    })),
                  },
                  {
                    title: "Daily habits",
                    items: plan.sampleDay.checklist.map((label, i) => ({
                      key: "habit-" + i,
                      label,
                      note: "",
                    })),
                  },
                ].map((group) => (
                  <Panel key={group.title} title={group.title} dense>
                    <div className={styles.checklist}>
                      {group.items.map((item) => (
                        <label key={item.key}>
                          <input
                            type="checkbox"
                            checked={done.includes(item.key)}
                            onChange={() => setDone((current) => toggleDemoItem(current, item.key))}
                          />
                          <span>
                            {item.label}
                            {item.note && <small>{item.note}</small>}
                          </span>
                        </label>
                      ))}
                    </div>
                  </Panel>
                ))}
              </div>
              <p className={styles.demoNote}>
                This sample day uses the built-in study plan. Checking a task does not add a mock or
                change its attempt date.
              </p>
            </>
          )}
          <div className={styles.demoFoot}>
            Synthetic data · No account required · Nothing is saved
          </div>
        </div>
      </div>
    </div>
  );
}
