"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { formatScore, formatNumber } from "@/features/attempts/domain";
import { shortDate } from "@/platform/format";
import type {
  MockAnalysisMeasured,
  MockAnalysisReport,
  MockAnalysisTodoSuggestion,
} from "@/features/ai/mock-analysis";

function pct(value: number | null | undefined) {
  return value == null ? "—" : `${formatNumber(value, 1)}%`;
}

function rangeText(dateFrom: string | null, dateTo: string | null) {
  if (!dateFrom && !dateTo) return "No dated result";
  if (dateFrom && dateTo && dateFrom !== dateTo) {
    return `${shortDate(dateFrom)} – ${shortDate(dateTo)}`;
  }
  return shortDate(dateFrom ?? dateTo ?? "");
}

function trendLabel(trend: "improving" | "steady" | "declining") {
  return trend === "improving" ? "Improving" : trend === "declining" ? "Declining" : "Steady";
}

function trendTone(trend: "improving" | "steady" | "declining") {
  return trend === "improving" ? "success" : trend === "declining" ? "warning" : "neutral";
}

function ForecastSection({
  forecast,
  explanation,
}: {
  forecast: MockAnalysisMeasured["forecast"];
  explanation: string;
}) {
  return (
    <section aria-labelledby="analysis-forecast-heading" className="border-t border-border pt-4">
      <div className="flex flex-wrap items-center gap-2">
        <Icon name="chartLine" size={14} tone="primary" className="size-3.5 shrink-0" />
        <h3
          id="analysis-forecast-heading"
          className="font-serif text-base font-medium leading-tight text-foreground"
        >
          Next full mock
        </h3>
        <Badge tone="primary" size="sm">
          Estimate
        </Badge>
      </div>
      {forecast.available ? (
        <>
          <div className="mt-3 grid items-end gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="font-serif text-2xl font-semibold tracking-[-0.02em] tabular-nums text-foreground">
                {pct(forecast.projectedPercentage)}
              </p>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                Projected next full-mock percentage
                {forecast.projectedScore != null && forecast.projectedMaxScore != null
                  ? ` · ${formatScore(forecast.projectedScore)}/${forecast.projectedMaxScore} marks`
                  : ""}
              </p>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div className="min-w-0">
                <dt className="text-muted-foreground">Likely range</dt>
                <dd className="mt-0.5 font-medium tabular-nums text-foreground">
                  {pct(forecast.range.low)}–{pct(forecast.range.high)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Trend</dt>
                <dd className="mt-0.5">
                  <Badge tone={trendTone(forecast.trend)} size="sm">
                    {trendLabel(forecast.trend)}
                  </Badge>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Basis</dt>
                <dd className="mt-0.5 tabular-nums text-foreground">
                  {forecast.basisCount} full mock{forecast.basisCount === 1 ? "" : "s"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-muted-foreground">Latest full mock</dt>
                <dd className="mt-0.5 tabular-nums text-foreground">
                  {pct(forecast.latestPercentage)}
                </dd>
              </div>
            </dl>
          </div>
          {!forecast.maxScoreComparable ? (
            <p className="mt-2 text-xs leading-5 text-muted-foreground">
              Score marks are not projected because the full mocks in this window use different
              maximum marks. The percentage estimate stays comparable.
            </p>
          ) : null}
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            An estimate from your selected full mocks and their past variation — not a guarantee or
            a target achievement.
          </p>
        </>
      ) : (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {forecast.reason === "no-full-mocks"
            ? "No full mock is in this window yet, so there is no full-mock trend to project."
            : `This window has ${forecast.basisCount} full mock${forecast.basisCount === 1 ? "" : "s"}; at least two are needed to project a trend.`}
          {forecast.latestPercentage != null
            ? ` Latest full-mock percentage: ${pct(forecast.latestPercentage)}.`
            : ""}
        </p>
      )}
      {explanation ? (
        <p className="mt-3 text-sm leading-relaxed text-foreground">{explanation}</p>
      ) : null}
    </section>
  );
}

function WeakAreaSection({
  analysis,
  report,
}: {
  analysis: MockAnalysisMeasured;
  report: MockAnalysisReport;
}) {
  const notes = new Map(report.weakAreas.map((row) => [row.subjectId, row]));
  return (
    <section aria-labelledby="analysis-weak-heading" className="border-t border-border pt-4">
      <div className="flex items-center gap-2">
        <Icon name="target" size={14} tone="primary" className="size-3.5 shrink-0" />
        <h3
          id="analysis-weak-heading"
          className="font-serif text-base font-medium leading-tight text-foreground"
        >
          Weak areas
        </h3>
      </div>
      {analysis.weakAreas.length === 0 ? (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          No merit subject results are in this window yet.
        </p>
      ) : (
        <ul aria-label="Measured weak areas" className="mt-2">
          {analysis.weakAreas.map((row) => {
            const note = notes.get(row.subjectId);
            return (
              <li key={row.subjectId} className="border-t border-border/70 py-3 first:border-t-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-foreground">{row.label}</p>
                  <div className="flex items-center gap-2">
                    {row.lowEvidence ? (
                      <Badge tone="warning" size="sm">
                        Low evidence
                      </Badge>
                    ) : null}
                    <span className="font-serif text-lg font-semibold tabular-nums text-foreground">
                      {pct(row.scorePercentage)}
                    </span>
                  </div>
                </div>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Accuracy {pct(row.weightedAccuracy)} · Attempt rate {pct(row.attemptRate)} ·{" "}
                  {row.resultCount} result{row.resultCount === 1 ? "" : "s"}
                </p>
                {note?.observation ? (
                  <p className="mt-2 text-sm leading-relaxed text-foreground">{note.observation}</p>
                ) : null}
                {note?.focus ? (
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">
                    <span className="font-medium text-foreground">Focus:</span> {note.focus}
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {analysis.qualifyingSubjects.length > 0 ? (
        <div className="mt-3 border-t border-border/70 pt-3">
          <h4 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            Qualifying readiness
          </h4>
          <ul aria-label="Qualifying subjects" className="mt-2 space-y-1.5">
            {analysis.qualifyingSubjects.map((row) => (
              <li
                key={row.subjectId}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
              >
                <span className="font-medium text-foreground">{row.label}</span>
                <span className="tabular-nums text-muted-foreground">
                  {row.scorePercentage == null ? "Not recorded" : pct(row.scorePercentage)}
                </span>
                <span className="text-muted-foreground">
                  · {row.resultCount} result{row.resultCount === 1 ? "" : "s"}
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Qualifying papers are a separate gate and are not counted as merit weak areas.
          </p>
        </div>
      ) : null}
    </section>
  );
}

function SuggestionsSection({
  suggestions,
  onReviewTodos,
}: {
  suggestions: MockAnalysisTodoSuggestion[];
  onReviewTodos?: (suggestions: MockAnalysisTodoSuggestion[]) => void;
}) {
  return (
    <section aria-labelledby="analysis-todos-heading" className="border-t border-border pt-4">
      <div className="flex items-center gap-2">
        <Icon name="listChecks" size={14} tone="primary" className="size-3.5 shrink-0" />
        <h3
          id="analysis-todos-heading"
          className="font-serif text-base font-medium leading-tight text-foreground"
        >
          Suggested to-dos
        </h3>
      </div>
      {suggestions.length === 0 ? (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          No task suggestions were made from this window.
        </p>
      ) : (
        <>
          <ul aria-label="Suggested to-dos" className="mt-2">
            {suggestions.map((suggestion, index) => (
              <li
                key={`${suggestion.title}-${index}`}
                className="border-t border-border/70 py-3 first:border-t-0"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 text-sm font-medium leading-snug text-foreground">
                    {suggestion.title}
                  </p>
                  <Badge
                    tone={
                      suggestion.priority === "high"
                        ? "warning"
                        : suggestion.priority === "low"
                          ? "neutral"
                          : "primary"
                    }
                    size="sm"
                  >
                    {suggestion.priority}
                  </Badge>
                </div>
                {suggestion.notes ? (
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{suggestion.notes}</p>
                ) : null}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {onReviewTodos ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => onReviewTodos(suggestions)}
                icon={<Icon name="listChecks" size={13} />}
              >
                Review in Plan Todo
              </Button>
            ) : null}
            <p className="text-xs leading-5 text-muted-foreground">
              Nothing is saved until you choose dates and apply in Plan Todo.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * The unboxed transcript report for Analyse Mocks. Sections are separated by
 * rules; only the review action is a control. The measured half is supplied by
 * the server and is never recalculated from model prose here.
 */
export function MockAnalysisReportView({
  analysis,
  report,
  onReviewTodos,
  preview = false,
}: {
  analysis: MockAnalysisMeasured;
  report: MockAnalysisReport;
  onReviewTodos?: (suggestions: MockAnalysisTodoSuggestion[]) => void;
  preview?: boolean;
}) {
  const { coverage, sample, forecast, target } = analysis;
  const smallSample = sample.scopeUnder20 || sample.fullMockBasisUnder20;
  return (
    <section aria-label="Mock analysis" className="flex min-w-0 flex-col gap-4">
      <header className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="primary" size="sm">
            Analyse Mocks
          </Badge>
          <span className="text-xs text-muted-foreground">
            {coverage.examName} · {coverage.tierLabel}
          </span>
        </div>
        <h2 className="mt-2 break-words font-serif text-xl font-medium leading-tight text-foreground">
          {report.headline}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-foreground">{report.summary}</p>
        <p className="mt-3 text-xs leading-5 text-muted-foreground">
          {coverage.windowLabel} · {coverage.includedCount} saved test
          {coverage.includedCount === 1 ? "" : "s"} ({coverage.fullMocks} full,{" "}
          {coverage.subjectMocks} subject, {coverage.sectionalMocks} sectional) ·{" "}
          {rangeText(coverage.dateFrom, coverage.dateTo)}
        </p>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Shared with the AI provider: this window&apos;s dates, scores, accuracy and subject
          counts. Names, notes, IDs, platforms, files and journal entries are not sent.{" "}
          {coverage.detailOmitted > 0
            ? `Aggregates and forecast cover all ${coverage.includedCount} selected tests; per-test detail was shared for ${coverage.detailShared} to fit the context limit.`
            : `Per-test detail was shared for all ${coverage.detailShared} selected tests.`}
        </p>
        {target.comparable && target.percentage != null ? (
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            Target {pct(target.percentage)}
            {target.latestFullMockPercentage != null && target.gapToTargetPercentage != null
              ? ` · latest full mock ${pct(target.latestFullMockPercentage)} (${target.gapToTargetPercentage >= 0 ? "+" : ""}${formatNumber(target.gapToTargetPercentage, 1)} pts)`
              : ""}
            . A target gap is not a prediction.
          </p>
        ) : null}
      </header>

      {smallSample ? (
        <div
          role="note"
          className="rounded-[var(--radius-control)] border border-warning/35 bg-warning/10 px-3 py-2 text-xs leading-5 text-warning"
        >
          {sample.scopeUnder20
            ? `Fewer than ${sample.comfortableSize} tests are in this window (${sample.includedCount}); this reads as a small sample.`
            : ""}{" "}
          {sample.fullMockBasisUnder20
            ? `The forecast uses ${sample.fullMockBasis} full mock${sample.fullMockBasis === 1 ? "" : "s"}, fewer than ${sample.comfortableSize}; treat the projection as directional.`
            : ""}
        </div>
      ) : null}

      <ForecastSection forecast={forecast} explanation={report.forecastExplanation} />
      <WeakAreaSection analysis={analysis} report={report} />
      {preview ? (
        <p className="border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
          Still drafting the explanation and suggested to-dos. Review unlocks when the analysis
          finishes.
        </p>
      ) : (
        <SuggestionsSection suggestions={report.todoSuggestions} onReviewTodos={onReviewTodos} />
      )}
    </section>
  );
}
