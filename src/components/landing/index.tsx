import Link from "next/link";
import { subjectStats, totals, SUBJECTS, type SubjectId } from "@/lib/domain";
import { shortDate } from "@/lib/format";
import { Icon } from "@/components/icon";
import { LandingError } from "./landing-error";
import { LANDING_PLAN } from "./plan-data";
import { LANDING_ATTEMPTS, LANDING_LATEST, LANDING_FULL_MOCKS, LANDING_TARGET } from "./fixtures";
import { FibreStory, LandingTheme } from "./fibre-story";
import { FibreWorkspacePreview } from "./fibre-workspace-preview";
import { FibreDemo, DemoLink } from "./fibre-demo";
import { ScoreTrend, Session } from "./fibre-examples";
import { Faq } from "./faq";
import type { CSSProperties } from "react";
import { FIBRE_CHAPTERS } from "./fibre-chapters";
import { FAQ_GROUPS } from "./faq-data";
import styles from "./fibre-journey.module.css";

const score = totals(LANDING_LATEST);
const gap = LANDING_TARGET - score.score;
const trend = LANDING_FULL_MOCKS.map((a) => ({
  score: totals(a).score,
  date: shortDate(a.completedAt),
}));
const colors: Record<SubjectId, string> = {
  quant: "var(--chart-1)",
  reasoning: "var(--chart-2)",
  english: "var(--chart-3)",
  ga: "var(--chart-4)",
  computer: "var(--chart-5)",
};
const subjects = LANDING_LATEST.subjects
  .filter((s) => !s.qualifying)
  .map((s) => ({ ...s, ...subjectStats(s, LANDING_LATEST.marking) }));
const focus = subjects.reduce((a, b) => (a.percentage < b.percentage ? a : b));
const focusName = SUBJECTS[focus.subjectId].name;
function Mark() {
  return (
    <svg
      className={styles.mark}
      aria-hidden="true"
      viewBox="0 0 36 36"
      fill="none"
      strokeLinecap="round"
      strokeWidth="6"
    >
      <path d="M4 26L11 14" stroke="var(--sky)" />
      <path d="M13 28L26 6" stroke="var(--iris)" />
      <path d="M24 27L32 14" stroke="var(--orchid)" />
    </svg>
  );
}
function Brand() {
  return (
    <a href="#top" data-story-jump className={styles.brand}>
      <Mark />
      SSC Insight
    </a>
  );
}
function Links() {
  return (
    <>
      <DemoLink>Live demo</DemoLink>
      <a href="#features" data-story-jump>
        Features
      </a>
      <a href="#questions" data-story-jump>
        FAQ
      </a>
    </>
  );
}
function Arrow() {
  return <Icon name="arrowRight" size={17} animated={false} />;
}
function Silk({ closing = false }: { closing?: boolean }) {
  const id = closing ? "gather" : "flow";
  return (
    <svg
      aria-hidden="true"
      className={styles.silk}
      viewBox="0 0 1440 480"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={id}>
          <stop stopColor="var(--sky)" />
          <stop offset=".21" stopColor="var(--iris)" />
          <stop offset=".47" stopColor="var(--orchid)" />
          <stop offset=".72" stopColor="var(--sky)" />
          <stop offset=".9" stopColor="var(--iris)" />
          <stop offset="1" stopColor="var(--orchid)" />
        </linearGradient>
      </defs>
      <g fill="none" stroke={"url(#" + id + ")"}>
        {Array.from({ length: 56 }, (_, i) => {
          const t = i / 55;
          return (
            <path
              key={i}
              strokeWidth={i % 7 === 0 ? 1.8 : 0.8}
              opacity={0.2 + 0.55 * Math.sin(Math.PI * t)}
              d={
                closing
                  ? "M-20 " +
                    (40 + t * 360) +
                    " C260 " +
                    (560 - t * 540) +
                    " 510 240 720 240 S1150 " +
                    (t * 540 - 90) +
                    " 1460 " +
                    (440 - t * 360)
                  : "M-30 " +
                    (40 + 250 * t) +
                    " C220 " +
                    (90 + 450 * t) +
                    " 230 " +
                    (470 - 300 * t) +
                    " 530 " +
                    (350 + 70 * t) +
                    " S915 " +
                    (410 - 80 * t) +
                    " 1110 " +
                    (260 + 60 * t) +
                    " S1280 " +
                    (385 - 410 * t) +
                    " 1470 " +
                    (40 + 235 * t)
              }
            />
          );
        })}
      </g>
    </svg>
  );
}
function Bars() {
  return (
    <div className={styles.bars}>
      {subjects.map((s) => (
        <div key={s.subjectId}>
          <span>{SUBJECTS[s.subjectId].short}</span>
          <strong>
            {s.score} / {s.maxScore}
          </strong>
          <div>
            <i
              style={
                {
                  width: s.percentage + "%",
                  "--subject": colors[s.subjectId],
                  background: "var(--subject)",
                } as CSSProperties
              }
            />
          </div>
        </div>
      ))}
    </div>
  );
}
function History() {
  return (
    <div className={styles.history}>
      {LANDING_FULL_MOCKS.slice(-3)
        .reverse()
        .map((a) => (
          <details key={a.id}>
            <summary>
              {a.name}
              <b>
                {totals(a).score} / {totals(a).maxScore}
              </b>
              <Icon name="chevronDown" animated={false} size={16} />
            </summary>
            {a.subjects
              .filter((s) => !s.qualifying)
              .map((s) => (
                <p key={s.subjectId}>
                  {SUBJECTS[s.subjectId].short}{" "}
                  <span>
                    {subjectStats(s, a.marking).score} / {subjectStats(s, a.marking).maxScore}
                  </span>
                </p>
              ))}
          </details>
        ))}
    </div>
  );
}
const tools = [
  [
    "sparkles",
    "AI study assistant",
    "Ask about your study history and review suggestions before changing your plan.",
    "Which topics should I review?",
  ],
  [
    "bookOpen",
    "Private journal",
    "Reflect on a tricky paper in a journal encrypted with server-held keys.",
    "Today’s reflection",
  ],
  [
    "folder",
    "Study materials",
    "Keep notes and revision resources together in folders.",
    "Revision / General Awareness",
  ],
  [
    "download",
    "Data and backup",
    "Export your records manually and preview a restore before applying it.",
    "Study records · JSON",
  ],
] as const;
const chapterStyle = (index: number) =>
  ({ "--duration": FIBRE_CHAPTERS[index].length }) as CSSProperties;
export function Landing({ errorCode }: { errorCode?: string }) {
  return (
    <FibreStory>
      <LandingError errorCode={errorCode} />
      <a href="#workspace" data-story-jump className={styles.skip}>
        Skip to workspace
      </a>
      <header data-header className={styles.nav}>
        <Brand />
        <nav aria-label="Main">
          <Links />
        </nav>
        <div>
          <LandingTheme />
          <Link href="/sign-in">Sign in</Link>
          <Link href="/sign-up" className={styles.navCta}>
            Get started <Arrow />
          </Link>
          <details>
            <summary aria-label="Menu">
              <Icon name="menu" animated={false} size={21} />
            </summary>
            <nav aria-label="Mobile">
              <Links />
              <Link href="/sign-up">Get started free</Link>
            </nav>
          </details>
        </div>
      </header>
      <main>
        <section id="top" className={styles.hero}>
          <div className={styles.eyebrow}>
            <Icon name="sparkles" animated={false} size={16} /> SSC exam preparation
          </div>
          <h1 tabIndex={-1} data-focus>
            Know where you stand.
            <br />
            Know what to <em>practice next.</em>
          </h1>
          <p>
            Track your SSC mock scores, discover your weak subjects and build a study plan around
            your progress.
          </p>
          <div className={styles.actions}>
            <DemoLink className={styles.primary}>
              Try the live demo <Arrow />
            </DemoLink>
            <Link href="/sign-up" className={styles.secondary}>
              Get started free
            </Link>
          </div>
          <small>No account needed for the demo</small>
          <div className={styles.stage}>
            <Silk />
            <div className={styles.snapshot}>
              <div className={styles.snapshotHead}>
                <span>
                  <Mark />
                  Performance overview
                </span>
                <span>Sample · SSC CGL Tier 2</span>
              </div>
              <div className={styles.snapshotBody}>
                <div className={styles.score}>
                  <span>Latest mock score</span>
                  <strong>
                    {score.score}
                    <small> / {score.maxScore}</small>
                  </strong>
                  <span>{gap} marks to target</span>
                </div>
                <ScoreTrend points={trend} target={LANDING_TARGET} compact />
                <Bars />
              </div>
            </div>
          </div>
        </section>
        <section id="platform" style={chapterStyle(1)} className={styles.split}>
          <div>
            <span className={styles.kicker}>Mock results</span>
            <h2 data-focus tabIndex={-1}>
              A score is only the beginning.
            </h2>
            <p>
              Across {trend.length} full mocks, your score went from {trend[0].score} to{" "}
              {score.score}. Even with a dip in the middle, you’re now {gap} marks away from your
              target.
            </p>
          </div>
          <div className={styles.paper}>
            <span>SSC CGL Tier 2 · Sample result</span>
            <div className={styles.numbers}>
              {[
                ["Latest score", score.score],
                ["Target", LANDING_TARGET],
                ["Gap", gap],
              ].map(([label, n]) => (
                <div key={label}>
                  {label}
                  <strong>
                    {n}
                    <small>{label === "Gap" ? " marks" : " / " + score.maxScore}</small>
                  </strong>
                </div>
              ))}
            </div>
            <ScoreTrend points={trend} target={LANDING_TARGET} />
          </div>
        </section>
        <section
          id="solution"
          style={chapterStyle(2)}
          className={styles.split + " " + styles.reverse}
        >
          <div>
            <span className={styles.kicker}>Subject performance</span>
            <h2 data-focus tabIndex={-1}>
              See what your total score hides.
            </h2>
            <p>
              {focusName} has the lowest score percentage in this attempt. Start by reviewing the{" "}
              {focus.incorrect} incorrect answers.
            </p>
          </div>
          <div className={styles.paper}>
            <div className={styles.chartHeader}>
              <strong>Merit subjects</strong>
              <span>
                {score.score} / {score.maxScore}
              </span>
            </div>
            <Bars />
            <p>
              Marks earned out of the available marks. Computer Knowledge is qualifying and scored
              separately.
            </p>
          </div>
        </section>
        <section id="assembly" style={chapterStyle(3)} className={styles.split}>
          <div>
            <span className={styles.kicker}>Study planning</span>
            <h2 data-focus tabIndex={-1}>
              Give your next study session a purpose.
            </h2>
            <p>
              Turn those mistakes into a short review session. Try checking off the sample tasks as
              you go.
            </p>
          </div>
          <div className={styles.paper}>
            <span>Example session</span>
            <Session
              title={focusName}
              tasks={[
                "Review " + focus.incorrect + " incorrect answers",
                "Revise the topics behind those mistakes",
                "Complete a short practice set",
                "Note what needs another review",
              ]}
            />
          </div>
        </section>
        <section id="workspace" className={styles.workspace}>
          <h2 data-focus tabIndex={-1}>
            Take SSC Insight for a spin.
          </h2>
          <FibreDemo attempts={LANDING_ATTEMPTS} plan={LANDING_PLAN}>
            <FibreWorkspacePreview plan={LANDING_PLAN} assembly />
          </FibreDemo>
        </section>
        <section id="features" className={styles.features}>
          <h2 data-focus tabIndex={-1}>
            Everything you need to understand your preparation.
          </h2>
          {(
            [
              [
                "results",
                "Mock tracking",
                "Revisit any attempt",
                "Compare full mocks, subject tests and sectionals. Open a sample row to see how each subject contributed.",
                "Explore results",
                <History key="history" />,
              ],
              [
                "performance",
                "Performance",
                "Follow the trend",
                "Select a point to inspect a sitting. In the demo, switch between full papers and individual subjects to see where your marks changed.",
                "Explore analytics",
                <ScoreTrend key="trend" points={trend} target={LANDING_TARGET} />,
              ],
              [
                "plan",
                "Study planning",
                "Make time for practice",
                "Work through assignments and daily habits at your own pace. Logging a mock leaves your schedule in your hands.",
                "Explore planning",
                <Session
                  key="day"
                  title={"Day " + LANDING_PLAN.sampleDay.day}
                  tasks={[
                    ...LANDING_PLAN.sampleDay.tasks.slice(0, 2).map((t) => t.name),
                    ...LANDING_PLAN.sampleDay.checklist.slice(0, 1),
                  ]}
                />,
              ],
            ] as const
          ).map(([view, label, title, body, action, example], i) => (
            <div key={view} className={styles.split + (i % 2 ? " " + styles.reverse : "")}>
              <div>
                <span className={styles.kicker}>{label}</span>
                <h3>{title}</h3>
                <p>{body}</p>
                <DemoLink view={view} className={styles.textLink}>
                  {action}
                  <Arrow />
                </DemoLink>
              </div>
              <div className={styles.paper}>{example}</div>
            </div>
          ))}
        </section>
        <section id="use-cases" className={styles.tools}>
          <h2 tabIndex={-1} data-focus>
            A little more room for the way you study.
          </h2>
          <div>
            {tools.map(([icon, title, description, sample]) => (
              <article key={icon}>
                <h3>{title}</h3>
                <p>{description}</p>
                <div aria-hidden="true">
                  <Icon name={icon} animated={false} size={22} />
                  {sample}
                </div>
              </article>
            ))}
          </div>
        </section>
        <section id="questions" className={styles.questions}>
          <div>
            <h2 data-focus tabIndex={-1}>
              Questions before you begin?
            </h2>
            <p>
              Your workspace is private. AI is optional, and you decide when to export your data.
            </p>
          </div>
          <div>
            {FAQ_GROUPS.map(({ title, items }) => {
              return (
                <div key={title}>
                  <h3>{title}</h3>
                  <div className={styles.accordion}>
                    <Faq items={items} />
                  </div>
                  <noscript>
                    <dl>
                      {items.map((item) => (
                        <div key={item.question}>
                          <dt>{item.question}</dt>
                          <dd>{item.answer}</dd>
                        </div>
                      ))}
                    </dl>
                  </noscript>
                </div>
              );
            })}
          </div>
        </section>
        <section id="closing" className={styles.closing}>
          <div>
            <Silk closing />
            <Mark />
          </div>
          <h2 data-focus tabIndex={-1}>
            Your next mock can teach you more.
          </h2>
          <p>Start tracking your preparation with SSC Insight.</p>
          <div className={styles.actions}>
            <Link className={styles.primary} href="/sign-up">
              Get started free <Arrow />
            </Link>
            <DemoLink className={styles.secondary}>Explore the demo</DemoLink>
          </div>
        </section>
      </main>
      <footer className={styles.footer}>
        <Brand />
        <nav aria-label="Footer">
          <Links />
          <Link href="/sign-in">Sign in</Link>
          <Link href="/sign-up">Get started free</Link>
        </nav>
      </footer>
    </FibreStory>
  );
}
