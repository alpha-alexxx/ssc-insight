import * as React from "react";
import { createRoot } from "react-dom/client";
import "../../../src/app/globals.css";
import { ThemeStyleProvider, useThemePrefs } from "@/components/ui/theme-style-provider";
import { PromptComposer } from "@/features/ai/client/prompt-composer";
import { MockAnalysisReportView } from "@/features/ai/client/mock-analysis-report";
import { AnalysisDataPicker } from "@/app/(workspace)/ask/_ask/analysis-data-picker";
import { ToolCornerTab } from "@/app/(workspace)/ask/_ask/tool-corner-tab";
import {
  buildMeasuredMockAnalysis,
  type MockAnalysisReport,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";
import type { AnalyticsAttempt, PatternShape, SubjectResult } from "@/features/attempts/domain";

const PATTERN: PatternShape = {
  examId: "cgl",
  tierId: "tier2",
  tierLabel: "Tier 2 — Paper I",
  subjects: [
    { subjectId: "quant", questions: 30, qualifying: false },
    { subjectId: "reasoning", questions: 30, qualifying: false },
    { subjectId: "english", questions: 45, qualifying: false },
    { subjectId: "ga", questions: 25, qualifying: false },
    { subjectId: "computer", questions: 20, qualifying: true },
  ],
  marking: { correct: 3, incorrect: 1 },
  sections: [],
};

function subject(
  subjectId: SubjectResult["subjectId"],
  correct: number,
  incorrect: number,
): SubjectResult {
  return {
    subjectId,
    questions:
      subjectId === "english" ? 45 : subjectId === "ga" || subjectId === "computer" ? 25 : 30,
    correct,
    incorrect,
    qualifying: subjectId === "computer",
    timeSeconds: null,
  };
}

function attempt(index: number): AnalyticsAttempt {
  const date = new Date(Date.UTC(2026, 8, 1) + index * 86_400_000).toISOString();
  return {
    id: `sample-${index}`,
    name: `Sample Mock ${index + 1}`,
    platform: "Sample Platform",
    completedAt: date,
    type: "full",
    examId: "cgl",
    tierId: "tier2",
    marking: PATTERN.marking,
    scoreOverride: (48 + index * 1.6) * 3.9,
    overallTimeSeconds: null,
    rank: null,
    participants: null,
    percentile: null,
    source: "manual",
    schemaVersion: 2,
    createdAt: date,
    updatedAt: date,
    subjects: [
      subject("quant", 18 + (index % 4), 4),
      subject("reasoning", 26, 2),
      subject("english", 35, 4),
      subject("ga", 11 + (index % 3), 7),
      subject("computer", 17, 2),
    ],
  };
}

const attempts = Array.from({ length: 12 }, (_, index) => attempt(index));
const measured = buildMeasuredMockAnalysis({
  attempts,
  window: "last-20",
  pattern: PATTERN,
  examName: "SSC CGL",
  tierLabel: PATTERN.tierLabel,
  target: { marks: 320, maxScore: 390, comparable: true },
});
const focusedArea = measured.weakAreas[0]?.label ?? "General Awareness";
const report: MockAnalysisReport = {
  headline: `Projected ${measured.forecast.available ? measured.forecast.projectedPercentage : 55}% on your next full mock`,
  summary: `Across the last 12 saved tests, ${focusedArea} is the clearest gap while Reasoning stays steady. The forecast uses the full mocks in this window and is directional until the sample reaches 20.`,
  forecastExplanation:
    "Your full-mock percentages have drifted upward across the window. The projected range reflects the recent variation, so treat the next sitting as a checkpoint rather than a certainty.",
  weakAreas: measured.weakAreas.map((row) => ({
    subjectId: row.subjectId,
    observation: `${row.label} is at ${row.scorePercentage?.toFixed(1) ?? "—"}% across ${row.resultCount} result${row.resultCount === 1 ? "" : "s"}, below the other merit subjects.`,
    focus: `Use one timed ${row.label.toLowerCase()} drill and review every miss before the next full mock.`,
  })),
  todoSuggestions: [
    {
      title: "25-minute GA revision block",
      notes: "Cover the two lowest-scoring GA topics, then reattempt 15 questions.",
      priority: "high",
    },
    {
      title: "Timed Quant accuracy drill",
      notes: "20 questions with a 15-minute cap; log wrong answers by topic.",
      priority: "normal",
    },
    {
      title: "Review the next full mock's skipped questions",
      notes: "List why each skipped question was left and pick two to revisit.",
      priority: "low",
    },
  ],
};

function ThemeBridge() {
  const { setMode } = useThemePrefs();
  React.useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("mode");
    if (requested === "dark") setMode("dark");
    if (requested === "light") setMode("light");
  }, [setMode]);
  return null;
}

function Preview() {
  const [draft, setDraft] = React.useState("Focus on Quant accuracy");
  const [dataWindow, setDataWindow] = React.useState<MockAnalysisWindow>("last-20");
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [armed, setArmed] = React.useState(true);
  const [reviewed, setReviewed] = React.useState<number | null>(null);
  const [submitted, setSubmitted] = React.useState<string>("");

  return (
    <ThemeStyleProvider>
      <ThemeBridge />
      <main className="min-h-dvh bg-background px-3 py-5 text-foreground sm:px-6">
        <div className="mx-auto flex w-full max-w-[46rem] flex-col gap-6">
          <header className="flex items-start justify-between gap-3 border-b border-border/65 pb-3">
            <div>
              <h1 className="font-serif text-xl font-medium leading-tight text-foreground">
                Ask AI
              </h1>
              <p className="mt-0.5 text-xs text-muted-foreground">Study coach</p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
              Synthetic preview
            </span>
          </header>

          <MockAnalysisReportView
            analysis={measured}
            report={report}
            onReviewTodos={(suggestions) => setReviewed(suggestions.length)}
          />

          {reviewed != null ? (
            <p role="status" className="text-xs text-success">
              Synthetic review callback received {reviewed} suggestion
              {reviewed === 1 ? "" : "s"}.
            </p>
          ) : null}

          <div className="mt-auto">
            {submitted ? (
              <p role="status" className="mb-2 text-xs text-muted-foreground">
                Submitted: {submitted}
              </p>
            ) : null}
            <PromptComposer
              value={draft}
              onValueChange={setDraft}
              onSubmit={(value) => setSubmitted(`${value || "(empty focus)"} · ${dataWindow}`)}
              placeholder="Ask the agent, / for commands, @ for files"
              allowEmpty
              expandable
              rightAction={
                <AnalysisDataPicker
                  value={dataWindow}
                  onValueChange={setDataWindow}
                  open={pickerOpen}
                  onOpenChange={setPickerOpen}
                />
              }
              contextChip={
                armed
                  ? {
                      id: "analyse-mocks",
                      label: "Analyse Mocks",
                      onRemove: () => setArmed(false),
                      onOpen: () => setPickerOpen(true),
                      expanded: pickerOpen,
                    }
                  : undefined
              }
              renderToolCorner={(tool) => (
                <ToolCornerTab {...tool} onOpen={tool.onOpen ?? (() => {})} popup="dialog" />
              )}
              commands={[
                {
                  id: "analyse-mocks",
                  label: "Analyse Mocks",
                  description: "Forecast your next full mock, spot weak areas and suggest to-dos.",
                  keywords: ["analyse", "analyze", "mocks", "forecast", "weak"],
                  onSelect: () => setArmed(true),
                },
              ]}
            />
          </div>
        </div>
      </main>
    </ThemeStyleProvider>
  );
}

createRoot(document.getElementById("root")!).render(<Preview />);
