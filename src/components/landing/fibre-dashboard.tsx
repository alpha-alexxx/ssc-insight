import type { CSSProperties } from "react";
import { Icon, type IconName } from "@/components/icon";
import { shortDate } from "@/lib/format";
import { LANDING_FULL_MOCKS, LANDING_SUMMARY, LANDING_TARGET } from "./fixtures";
import { totals } from "@/lib/domain";
import type { LandingPlanData } from "./plan-facts";
import styles from "./fibre-landing.module.css";

const navigation: [IconName, string][] = [
  ["dashboard", "Overview"],
  ["history", "Mock history"],
  ["todayPlan", "Study plan"],
  ["chartLine", "Performance"],
  ["settings", "Settings"],
];

/** A server-rendered, explicitly synthetic workspace. No account data is fetched. */
export function FibreDashboard({ plan }: { plan: LandingPlanData }) {
  const s = LANDING_SUMMARY;
  const recent = LANDING_FULL_MOCKS.slice(-5);
  const gap = Math.max(0, LANDING_TARGET - s.latestScore);
  const metrics = [
    {
      label: "Latest score",
      value: String(s.latestScore),
      unit: `/ ${s.latestMax}`,
      note: "Full mock",
    },
    {
      label: "Average score",
      value: s.averagePercentage?.toFixed(1) ?? "—",
      unit: "%",
      note: `${s.mockCount} full mocks`,
    },
    {
      label: "Accuracy",
      value: s.latestAccuracy?.toFixed(1) ?? "—",
      unit: "%",
      note: "Latest full mock",
    },
    {
      label: "Target gap",
      value: String(gap),
      unit: "marks",
      note: `Target ${LANDING_TARGET} / ${s.latestMax}`,
    },
  ];
  return (
    <div
      className={styles.dashboardCard}
      aria-label="SSC Insight workspace preview with synthetic sample data"
    >
      <aside className={styles.sidebar} aria-label="Sample workspace navigation">
        <div className={styles.dashboardBrand}>
          <span className={styles.miniMark}>s.</span> Insight
          <span className={styles.brandCaption}>YOUR STUDY WORKSPACE</span>
        </div>
        <div className={styles.sampleAccount}>
          <span>A</span>
          <div>
            Aspirant workspace<small>SSC CGL · Tier 2</small>
          </div>
          <Icon name="chevronDown" size={14} animated={false} />
        </div>
        <ul>
          {navigation.map(([icon, label], i) => (
            <li key={label} className={i === 0 ? styles.activeItem : undefined}>
              <Icon name={icon} size={17} animated={false} />
              {label}
              {i === 0 && <span className={styles.activeDot} />}
            </li>
          ))}
        </ul>
        <div className={styles.sidebarNote}>
          <Icon name="shield" size={20} animated={false} />
          <p>
            Your progress.
            <br />
            Your own pace.
          </p>
          <span>Private by default</span>
        </div>
      </aside>
      <div
        className={styles.dashboardBody}
        tabIndex={0}
        role="region"
        aria-label="Sample study dashboard"
      >
        <header className={styles.dashboardHeader}>
          <div>
            <span className={styles.dashboardEyebrow}>YOUR PREPARATION, IN FOCUS</span>
            <h3>A clearer picture. A better next step.</h3>
          </div>
          <span className={styles.sampleChip}>Sample workspace</span>
        </header>
        <div className={styles.metrics}>
          {metrics.map((metric) => (
            <div className={styles.metric} key={metric.label}>
              <span>{metric.label}</span>
              <p>
                {metric.value}
                <small>{metric.unit}</small>
              </p>
              <span>{metric.note}</span>
            </div>
          ))}
        </div>
        <div className={styles.targetBar}>
          <span className={styles.targetIcon}>
            <Icon name="target" size={20} animated={false} />
          </span>
          <div>
            <strong>
              {gap === 0 ? "Your latest score meets your target" : `${gap} marks to your target`}
            </strong>
            <span>Make the next attempt a little more intentional.</span>
          </div>
          <span className={styles.targetFraction}>
            {s.latestScore}
            <small> / {LANDING_TARGET}</small>
          </span>
          <div className={styles.targetTrack}>
            <span style={{ width: `${Math.min(100, (s.latestScore / LANDING_TARGET) * 100)}%` }} />
          </div>
        </div>
        <div className={styles.dashboardGrid}>
          <section className={styles.trendCard} aria-labelledby="sample-trend-title">
            <header className={styles.cardHeader}>
              <div>
                <h4 id="sample-trend-title">Every mock tells a story</h4>
                <p>Last five full mocks · score percentage</p>
              </div>
              <span className={styles.chartLegend}>
                <i />
                Score
              </span>
            </header>
            <div
              className={styles.chart}
              role="img"
              aria-label={`Scores by attempt date: ${recent.map((a) => `${shortDate(a.completedAt)}: ${totals(a).score} out of ${totals(a).maxScore}`).join("; ")}. Target ${LANDING_TARGET} marks.`}
            >
              <div className={styles.chartAxis}>
                <span>100%</span>
                <span>75%</span>
                <span>50%</span>
                <span>25%</span>
              </div>
              <div className={styles.plot}>
                <div className={styles.chartGrid} />
                <div className={styles.chartTarget} style={{ bottom: `${s.targetPercentage}%` }}>
                  <span>Target</span>
                </div>
                {recent.map((a) => {
                  const t = totals(a);
                  return (
                    <div className={styles.barColumn} key={a.id}>
                      <div
                        className={styles.chartBar}
                        style={{ "--bar-height": `${Math.max(1, t.percentage)}%` } as CSSProperties}
                      >
                        <span>{t.score}</span>
                      </div>
                      <small>{shortDate(a.completedAt)}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
          <section className={styles.planCard} aria-labelledby="sample-plan-title">
            <header className={styles.cardHeader}>
              <div>
                <h4 id="sample-plan-title">Today has a direction</h4>
                <p>
                  Sample day {plan.sampleDay.day} · {plan.sampleDay.phaseName}
                </p>
              </div>
              <Icon name="todayPlan" size={18} animated={false} />
            </header>
            <ul>
              {plan.sampleDay.tasks.slice(0, 3).map((task, i) => (
                <li key={`${task.name}-${i}`}>
                  <span className={styles.taskCheck}>
                    <Icon name={i === 0 ? "check" : "minus"} size={12} animated={false} />
                  </span>
                  <div>
                    <strong>{task.name}</strong>
                    <small>
                      {task.questions} questions · {task.marks} marks
                    </small>
                  </div>
                  <span className={styles.taskIndex}>{String(i + 1).padStart(2, "0")}</span>
                </li>
              ))}
            </ul>
            <div className={styles.planFoot}>
              <span>{plan.days.length}-day study plan</span>
              <span>A little, every day.</span>
            </div>
          </section>
        </div>
        <footer className={styles.dashboardFoot}>
          <span>
            <i />
            Synthetic sample data. Your workspace starts empty.
          </span>
          <span>Built around your next attempt.</span>
        </footer>
      </div>
    </div>
  );
}
