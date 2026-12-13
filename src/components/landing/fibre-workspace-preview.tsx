import { DemoLink } from "./fibre-demo";
import { Panel } from "@/components/dashboard-panels";
import { Sparkline } from "@/components/sparkline";
import { LANDING_SUMMARY, LANDING_FULL_MOCKS, LANDING_TARGET } from "./fixtures";
import { totals } from "@/lib/domain";
import { shortDate } from "@/lib/format";
import type { LandingPlanData } from "./plan-facts";
import styles from "./fibre-journey.module.css";

/** Identical panel hierarchy for the assembly and the pre-interaction demo. */
export function FibreWorkspacePreview({
  plan,
  assembly = false,
}: {
  plan: LandingPlanData;
  assembly?: boolean;
}) {
  const s = LANDING_SUMMARY;
  return (
    <div className={styles.workspaceShell + (assembly ? " " + styles.exploded : "")}>
      <aside className={styles.workspaceSidebar}>
        <strong className={styles.workspaceBrand}>
          SSC <span>Insight</span>
        </strong>
        <span className={styles.sampleLabel}>Sample workspace</span>
        <div className={styles.workspaceNav}>
          <DemoLink>Mock results</DemoLink>
          <DemoLink view="performance">Performance</DemoLink>
          <DemoLink view="plan">Study plan</DemoLink>
        </div>
        <small>
          Your preparation,
          <br />
          with perspective.
        </small>
      </aside>
      <div className={styles.workspaceMain}>
        <header className={styles.workspaceHeader}>
          <span>Workspace / Overview</span>
          <span>SSC CGL · Tier 2</span>
        </header>
        <div className={styles.workspaceInner}>
          <div className={styles.previewLead}>
            <p>Your next move starts here.</p>
            <span>
              Day {plan.sampleDay.day} · {plan.sampleDay.phaseName}
            </span>
          </div>
          <div className={styles.metrics} data-layer="metrics">
            {[
              ["Latest score", s.latestScore + " / " + s.latestMax],
              ["Average", s.averagePercentage?.toFixed(1) + "%"],
              ["Accuracy", s.latestAccuracy?.toFixed(1) + "%"],
              ["Target gap", Math.max(0, LANDING_TARGET - s.latestScore) + " marks"],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <div className={styles.previewGrid}>
            <div data-layer="trend">
              <Panel title="Performance" description="Full mocks · score percentage" dense>
                <div className={styles.previewChart}>
                  <Sparkline
                    data={s.trend.map((p) => ({ value: p.percentage, date: shortDate(p.date) }))}
                    label="Sample full-mock scores"
                    height={120}
                    color="primary"
                    showScrubber={false}
                  />
                  <p>{s.mockCount} full mocks. One point per sitting.</p>
                </div>
              </Panel>
            </div>
            <div data-layer="plan">
              <Panel title="Today's focus" description="Sample study plan" dense>
                <ul className={styles.previewTasks}>
                  {plan.sampleDay.tasks.slice(0, 3).map((task) => (
                    <li key={task.name}>
                      <i />
                      <span>
                        {task.name}
                        <small>
                          {task.questions} questions · {task.marks} marks
                        </small>
                      </span>
                    </li>
                  ))}
                </ul>
              </Panel>
            </div>
          </div>
          <div className={styles.previewLedger} data-layer="results">
            <span>Latest result</span>
            <strong>{LANDING_FULL_MOCKS.at(-1)!.name}</strong>
            <span>{totals(LANDING_FULL_MOCKS.at(-1)!).percentage.toFixed(1)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
