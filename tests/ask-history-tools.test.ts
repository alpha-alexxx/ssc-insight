import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function source(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

function code(text: string) {
  return text
    .split("\n")
    .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
    .join("\n");
}

const view = code(source("src/app/(workspace)/ask/_ask/ask-view.tsx"));
const panels = code(source("src/app/(workspace)/ask/_ask/ask-tool-panels.tsx"));
const corner = code(source("src/app/(workspace)/ask/_ask/tool-corner-tab.tsx"));
const history = code(source("src/features/ai/client/chat-history.tsx"));
const analysisFlow = code(source("src/features/ai/client/mock-analysis-flow.tsx"));
const todoFlow = code(source("src/features/tasks/client/ai-composer.tsx"));
const mockFlow = code(source("src/features/ai/client/log-mock-flow.tsx"));

test("the tool chip cannot be removed while its run is active", () => {
  assert.match(
    corner,
    /disabled \? undefined : \(\s*<Tooltip content=\{`Remove \$\{label\} tool`\}>/,
    "Remove disappears while the chip is disabled",
  );
  assert.match(view, /disabled=\{toolBusy\}/, "the active run disables the corner chip");
  assert.match(
    view,
    /const requestModeChange = \(next: ComposerMode\) => \{[\s\S]{0,260}?if \(toolBusy\) return;/,
    "the guarded mode seam refuses to remove a running tool",
  );
  assert.match(
    view,
    /const openToolHistoryRecord = \(record: ToolHistoryRecord\) => \{\s*if \(toolBusy\) return;/,
    "history navigation cannot replace a running tool",
  );
  assert.match(
    view,
    /const selectHistoryEntry = \(id: string\) => \{\s*if \(toolBusy\) return;/,
    "history selection cannot detach a running tool",
  );
});

test("AskView persists every tool run in device-local history", () => {
  assert.match(view, /loadToolHistory\(\)/);
  assert.match(view, /saveToolHistory\(next\)/);
  assert.match(
    view,
    /const recordToolSnapshot = React\.useCallback\([\s\S]{0,260}?upsertToolHistory\(current, snapshot\)/,
  );
  assert.equal(
    (view.match(/onHistorySnapshot=\{recordToolSnapshot\}/g) ?? []).length,
    3,
    "Analyse, Todo and Mock all report snapshots to the history owner",
  );
  assert.match(view, /saved=\{savedTodo\}/);
  assert.match(view, /saved=\{savedMock\}/);
  assert.match(view, /saved=\{savedAnalyse\}/);
  assert.match(panels, /onHistorySnapshot=\{onHistorySnapshot\}/g);
  assert.match(panels, /saved=\{saved\}/g);
  for (const flow of [analysisFlow, todoFlow, mockFlow]) {
    assert.match(flow, /onHistorySnapshot\?: \(snapshot: ToolHistorySnapshot\) => void/);
    assert.match(flow, /historyRef\.current = onHistorySnapshot/);
    assert.match(flow, /publishHistory\("completed"/);
    assert.match(flow, /publishHistory\("failed"/);
    assert.match(flow, /publishHistory\("cancelled"/);
    assert.ok(
      !/localStorage|sessionStorage/.test(flow),
      "only AskView owns the history storage; flows report facts",
    );
  }
});

test("AskView merges chats, saved tool sessions and live background runs into one list", () => {
  assert.match(
    view,
    /const \[toolHistory, setToolHistory\] = React\.useState<ToolHistoryRecord\[\]>/,
  );
  assert.match(view, /useSyncExternalStore\(\s*subscribeLocalRuns,/);
  assert.match(view, /const savedEntries: ChatSummary\[\] = toolHistory\.map/);
  assert.match(view, /const activeEntries: ChatSummary\[\] = localRuns/);
  assert.match(view, /isActiveRunStatus\(run\.status\)/);
  assert.match(view, /live: true/);
  assert.match(view, /kind: record\.kind/);
  assert.match(view, /status: record\.status/);
  assert.match(view, /messages: toolHistoryMessages\(record\)/);
  assert.match(view, /const activeHistoryId =/);
  assert.match(view, /onSelect=\{onHistorySelect\}/);
  assert.match(view, /onNew=\{onHistoryNew\}/);
  assert.match(view, /onRename=\{onHistoryRename\}/);
  assert.match(view, /onDelete=\{onHistoryRemove\}/);
  assert.match(view, /const selectHistoryEntry = \(id: string\) => \{/);
  assert.match(view, /const renameHistoryEntry = \(id: string, title: string\) => \{/);
  assert.match(view, /const deleteHistoryEntry = \(id: string\) => \{/);
  assert.match(view, /renameToolHistory\(current, id, title\)/);
  assert.match(view, /removeToolHistory\(current, id\)/);
  assert.match(view, /historyActionsRef\.current = \{/);
  assert.match(view, /resumeBackgroundRun\(activeRun\)/);
});

test("reopening a saved tool session restores its output without re-running", () => {
  assert.match(view, /const applyToolHistoryRecord = \(record: ToolHistoryRecord\) => \{/);
  assert.match(view, /setRestoredTool\(record\)/);
  assert.match(view, /if \(mode === targetMode && restoredTool\?\.id === record\.id\) return/);
  assert.match(view, /setPendingHistory\(\{ kind: "tool", record \}\)/);
  assert.match(
    view,
    /history\?\.kind === "tool"[\s\S]{0,120}?applyToolHistoryRecord\(history\.record\)/,
  );
  assert.match(view, /restoredTool !== null/);
  assert.match(view, /savedAnalyse\?\.id \?\? analysisRun\?\.id/);

  assert.match(analysisFlow, /saved\?: AnalyseHistoryRecord \| null/);
  assert.match(
    analysisFlow,
    /useState<MockAnalysisResult \| null>\(\(\) => saved\?\.result \?\? null\)/,
  );
  assert.match(analysisFlow, /<SavedToolProcess[\s\S]{0,120}?kind="analyse"/);
  assert.match(todoFlow, /saved\?: TodoHistoryRecord \| null/);
  assert.match(
    todoFlow,
    /const \[draft, setDraft\] = useState<DraftResponse \| null>\(\(\) =>\s*saved\?\.draft\s*\?\s*historyDraftToDraft\(saved\.draft\)/,
  );
  assert.match(mockFlow, /saved\?: MockHistoryRecord \| null/);
  assert.match(
    mockFlow,
    /saved\?\.draft \? validateExtractionDraft\(savedReviewShape, saved\.draft\) : null/,
  );
  assert.match(mockFlow, /<SavedToolProcess[\s\S]{0,120}?kind="mock"/);
});

test("history rows show themed dots, tool icons and live-run state", () => {
  assert.match(history, /kind\?: ChatSummaryKind/);
  assert.match(history, /status\?: ChatSummaryStatus/);
  assert.match(history, /live\?: boolean/);
  assert.match(history, /data-history-dot=\{kind\}/);
  assert.match(history, /data-history-status=\{chat\.status \?\? "completed"\}/);
  assert.match(history, /bg-chart-2/);
  assert.match(history, /bg-success/);
  assert.match(history, /bg-warning/);
  assert.match(history, /animate-pulse motion-reduce:animate-none/);
  assert.match(history, /case "analyse":\s*\n\s*return "bg-chart-2"/);
  assert.match(history, /if \(!chat\.live\) \{/, "live runs do not offer rename/delete actions");
  assert.match(history, /analyse: "chartLine"/);
  assert.match(history, /todos: "listChecks"/);
  assert.match(history, /extract: "quant"/);
});

test("a pending chat run also shows as a running history dot", () => {
  assert.match(view, /const lastAssistant = \[\.\.\.conversation\.messages\]/);
  assert.match(
    view,
    /const running = Boolean\(lastAssistant\?\.runId && !lastAssistant\.stopped\)/,
  );
  assert.match(
    view,
    /kind: "chat",\s*\n\s*\.\.\.\(running \? \{ status: "running" as const \} : \{\}\)/,
  );
});

test("tool dirty guard still confirms before leaving, then applies the pending history choice", () => {
  assert.match(
    view,
    /history\?\.kind === "chat"[\s\S]{0,300}?ai\.chat\.history\.select\(history\.id\)/,
  );
  assert.match(view, /history\?\.kind === "new-chat"[\s\S]{0,120}?applyNewChat\(\)/);
  assert.match(view, /onDeny=\{\(\) => \{\s*setPendingMode\(null\);\s*setPendingHistory\(null\);/);
});
