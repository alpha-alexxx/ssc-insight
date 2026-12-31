import "server-only";
import { createAiTools } from "./definitions";
import type { AiToolContext, AiToolName } from "./contracts";

export { createAiTools };

export const READ_ONLY_AI_TOOL_NAMES: readonly AiToolName[] = [
  "getTrackerSummary",
  "getSubjectPerformance",
  "getRecentFullMocks",
  "calculateForecast",
  "summarizeWeakAreas",
  "proposeTodoReview",
  "findStudyPlanTasks",
];

export const AI_TOOL_DESCRIPTIONS: Readonly<Record<AiToolName, string>> = {
  getTrackerSummary: "Read active exam-tier tracker coverage, target and performance summary.",
  getSubjectPerformance: "Read subject score percentage, accuracy and result count.",
  getRecentFullMocks: "Read bounded recent full-mock profiles without names or notes.",
  calculateForecast: "Compute deterministic next-full-mock forecast from a saved-test window.",
  summarizeWeakAreas: "Compute measured weak merit subjects and qualifying readiness.",
  proposeTodoReview: "Prepare unsaved todo suggestions for the existing review flow.",
  findStudyPlanTasks: "Search the built-in study plan tasks.",
};

export function createAiToolsFor(context: AiToolContext) {
  return createAiTools(context);
}
