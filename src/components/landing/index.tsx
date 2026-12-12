import Link from "next/link";
import { Icon } from "@/components/icon";
import { LandingError } from "./landing-error";
import { LANDING_PLAN } from "./plan-data";
import { FibreDashboard } from "./fibre-dashboard";
import { FibreStory } from "./fibre-story";
import styles from "./fibre-landing.module.css";

function StoryHeading({
  lines,
  hero = false,
  id,
}: {
  lines: string[];
  hero?: boolean;
  id: string;
}) {
  const Tag = hero ? "h1" : "h2";
  return (
    <Tag id={id} tabIndex={-1} data-focus className={styles.heading}>
      <span className="sr-only">{lines.join(" ")}</span>
      {lines.map((line, i) => (
        <span
          className={styles.headingLine}
          key={line}
          aria-hidden="true"
          data-scramble
          data-delay={i * 0.27}
        >
          {line}
        </span>
      ))}
    </Tag>
  );
}
function Eyebrow({ children }: { children: string }) {
  return (
    <div className={styles.eyebrow}>
      <i aria-hidden="true" />
      <span data-scramble aria-hidden="true">
        {children}
      </span>
      <span className="sr-only">{children}</span>
    </div>
  );
}

/** The public story is rendered on the server; only its choreography is client-owned. */
export function Landing({ errorCode }: { errorCode?: string }) {
  return (
    <>
      <LandingError errorCode={errorCode} />
      <FibreStory>
        <a href="#workspace" data-story-jump="22.6" className={styles.skip}>
          Skip to the workspace preview
        </a>
        <header className={styles.nav} data-nav>
          <a
            className={styles.logo}
            href="#top"
            data-story-jump="3.2"
            aria-label="SSC Insight home"
          >
            <span className={styles.logoMark} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            <span>
              ssc<span className={styles.logoWeight}>insight</span>
              <b>.</b>
            </span>
          </a>
          <nav aria-label="Landing navigation">
            <a href="#platform" data-story-jump="5.5">
              The platform
            </a>
            <a href="#solution" data-story-jump="15.2">
              Your next move <span>+</span>
            </a>
            <a href="#workspace" data-story-jump="22.6">
              The workspace
            </a>
          </nav>
          <div className={styles.navActions}>
            <Link href="/sign-in" className={styles.signIn}>
              Sign in
            </Link>
            <Link href="/sign-up" className={styles.navCta}>
              Get started <Icon name="arrowUpRight" size={14} animated={false} />
            </Link>
          </div>
        </header>
        <main id="main-content">
          <section
            id="top"
            className={`${styles.panel} ${styles.hero}`}
            data-panel="hero"
            aria-labelledby="hero-title"
          >
            <Eyebrow>PREPARATION, CONNECTED</Eyebrow>
            <StoryHeading
              hero
              id="hero-title"
              lines={["Your mocks are data.", "Make them mean something."]}
            />
            <p className={styles.copy}>
              Find the pattern in your preparation. Bring your mocks, progress and study plan
              together — and see exactly where to go next.
            </p>
            <div className={styles.heroActions}>
              <Link href="/sign-up" className={styles.primaryCta}>
                <span>Get started for free</span>
                <span className={styles.plusDisc}>
                  <Icon name="plus" size={18} animated={false} />
                </span>
              </Link>
              <a href="#workspace" data-story-jump="22.6" className={styles.secondaryCta}>
                See the workspace <Icon name="arrowRight" size={16} animated={false} />
              </a>
            </div>
            <div className={styles.heroNote}>
              <span />
              Your effort, seen clearly. One attempt at a time.
            </div>
          </section>
          <section
            id="platform"
            className={`${styles.panel} ${styles.platform}`}
            data-panel="platform"
            aria-labelledby="platform-title"
          >
            <Eyebrow>ONE CONNECTED WORKSPACE</Eyebrow>
            <StoryHeading
              id="platform-title"
              lines={["One workspace.", "A clearer path to your target."]}
            />
            <p className={styles.copy}>
              Mocks, subject insights and your daily plan, in one place. Less time piecing it
              together. More time moving forward.
            </p>
            <div className={styles.platformFacts}>
              <span>Track every attempt</span>
              <i />
              <span>Understand your progress</span>
              <i />
              <span>Find your focus</span>
            </div>
          </section>
          <section
            id="solution"
            className={`${styles.panel} ${styles.solution}`}
            data-panel="solution"
            aria-labelledby="solution-title"
          >
            <Eyebrow>FROM INSIGHT TO ACTION</Eyebrow>
            <StoryHeading
              id="solution-title"
              lines={["Turn every result", "into your next move."]}
            />
            <p className={styles.copy}>
              A trend you can read. A target you can work towards.
              <br />A plan that starts with today.
            </p>
          </section>
          <section
            id="workspace"
            className={`${styles.panel} ${styles.workspace}`}
            data-panel="workspace"
            aria-labelledby="workspace-title"
          >
            <div className={styles.workspaceIntro}>
              <div>
                <span className={styles.workspaceLabel}>THE PICTURE COMES TOGETHER</span>
                <h2 id="workspace-title" data-focus tabIndex={-1}>
                  Your preparation. With perspective.
                </h2>
              </div>
              <Link href="/sign-up" className={styles.workspaceCta}>
                Make it yours <Icon name="arrowUpRight" size={15} animated={false} />
              </Link>
            </div>
            <FibreDashboard plan={LANDING_PLAN} />
          </section>
        </main>
        <div className={styles.stageFooter}>
          <span>Built for your next breakthrough.</span>
          <a href="#platform" data-story-jump="5.5" className={styles.scrollCue}>
            Scroll to see the connection <Icon name="arrowDown" size={15} animated={false} />
          </a>
        </div>
      </FibreStory>
    </>
  );
}
