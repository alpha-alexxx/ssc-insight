import { PlainIcon } from "@/components/ui/icon";
import { totals, type Attempt, formatNumber as n } from "@/features/attempts/domain";
import { longDate, mockTypeLabel, shortDate } from "@/platform/format";
import { tierLabelFor } from "@/platform/exams";
import styles from "@/features/attempts/client/attempt-outcome-card.module.css";

/** Short tier annotation ("Tier 1") — empty for single-tier custom exams. */
function tierSuffix(examId: string, tierId: string): string {
  const label = tierLabelFor(examId, tierId);
  return label === "Main" ? "" : label;
}

const radius = 40;
const circumference = 2 * Math.PI * radius;

function percent(value: number) {
  return Math.max(0, Math.min(100, value));
}

function ScoreRing({
  percentage,
  label,
  value,
  compact = false,
}: {
  percentage: number;
  label: string;
  value?: string;
  compact?: boolean;
}) {
  const length = (percent(percentage) / 100) * circumference;
  return (
    <div className={compact ? styles.ringSmall : styles.ring}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r={radius} className={styles.ringTrack} />
        <circle
          cx="50"
          cy="50"
          r={radius}
          className={styles.ringValue}
          strokeDasharray={`${Math.max(0, length - 1.5)} ${circumference}`}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className={styles.ringLabel}>
        <strong>{n(percentage)}%</strong>
        {!compact && <span>{label}</span>}
        {value && <i>{value}</i>}
      </div>
    </div>
  );
}

/**
 * Dated saved-attempt card for recent history and planner logs. The aggregate
 * card above has no single attempt date; this companion is the truthful place
 * to show `completedAt`, "Attempted" state, and a result action.
 */
export function AttemptRecordCard({
  attempt,
  onOpen,
}: {
  attempt: Attempt;
  onOpen: (attempt: Attempt) => void;
}) {
  const result = totals(attempt);
  const scorePercentage = result.maxScore ? (result.score / result.maxScore) * 100 : 0;
  const attemptedDate = longDate(attempt.completedAt);

  return (
    <article
      className={`${styles.card} ${styles.recordCard}`}
      aria-label={`${attempt.name}, attempted ${attemptedDate}`}
    >
      <div className={styles.recordLayout}>
        <ScoreRing compact percentage={scorePercentage} label="Score" />
        <div className={styles.recordMain}>
          <div className={styles.recordMeta}>
            <span className={styles.attemptedBadge}>
              <PlainIcon name="check" size={10} /> Attempted
            </span>
            <time dateTime={attempt.completedAt}>{longDate(attempt.completedAt)}</time>
          </div>
          <h3 title={attempt.name}>{attempt.name}</h3>
          <p>
            {attempt.platform} <span aria-hidden="true">·</span> {mockTypeLabel(attempt.type)}
            {tierSuffix(attempt.examId, attempt.tierId) && (
              <>
                {" "}
                <span className="text-xs uppercase tracking-wide text-muted-foreground">
                  {tierSuffix(attempt.examId, attempt.tierId)}
                </span>
              </>
            )}
            {attempt.createdAt && attempt.createdAt !== attempt.completedAt && (
              <>
                <span aria-hidden="true"> · </span>
                Logged {shortDate(attempt.createdAt)}
              </>
            )}
          </p>
        </div>
        <dl className={styles.recordStats}>
          <div>
            <dt>Score</dt>
            <dd>
              {n(result.score)}
              <span> / {n(result.maxScore)}</span>
            </dd>
          </div>
          <div>
            <dt>Accuracy</dt>
            <dd>{result.accuracy == null ? "—" : `${n(result.accuracy)}%`}</dd>
          </div>
        </dl>
        <button
          type="button"
          className={`${styles.recordAction}`}
          aria-label={`View result for ${attempt.name}`}
          onClick={() => onOpen(attempt)}
        >
          <PlainIcon name="arrowRight" size={16} />
        </button>
      </div>
    </article>
  );
}
