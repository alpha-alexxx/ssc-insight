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
  assert.match(view, /const localEntries: ChatSummary\[\] = localRuns/);
  assert.match(view, /const serverEntries: ChatSummary\[\] = serverRuns/);
  assert.match(view, /isActiveRunStatus\(run\.status\)/);
  assert.match(view, /live: true/);
  assert.match(view, /kind: record\.kind/);
  assert.match(view, /status: record\.status/);
  assert.match(view, /attention: toolHistoryAttention\(record\)/);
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
  assert.match(view, /resumeBackgroundRun\(localRun\)/);
  assert.match(view, /resumeBackgroundRun\(\{/, "server runs resume with a constructed descriptor");
  assert.match(view, /listAiRuns\(\)/);
});

test("background runs surface only in history, never as a bar above the composer", () => {
  assert.ok(!/RunResumeBar/.test(view), "the Ask view no longer mounts a resume bar");
  assert.ok(!/Background runs/.test(view), "no generic bar copy sits over the composer");
  assert.ok(
    !/run-resume-bar/.test(view),
    "the Ask view no longer imports the retired bar component",
  );
  assert.match(
    view,
    /const serverEntries: ChatSummary\[\] = serverRuns/,
    "cross-device runs appear only as history rows",
  );
  assert.match(view, /serverRuns\.some\(\(run\) => run\.id === id\)/);
});

test("reopening a saved tool session restores its output without re-running", () => {
  assert.match(view, /const applyToolHistoryRecord = \(record: ToolHistoryRecord\) => \{/);
  assert.match(view, /markToolHistoryChecked\(current, record\.id\)/);
  assert.match(view, /setRestoredTool\(checkedRecord\)/);
  assert.match(
    view,
    /const checkedRecord = record\.checked === true \? record : \{ \.\.\.record, checked: true \}/,
  );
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

test("history rows show attention dots only, never a permanent dot per kind", () => {
  assert.match(history, /kind\?: ChatSummaryKind/);
  assert.match(history, /status\?: ChatSummaryStatus/);
  assert.match(history, /attention\?: ChatAttention \| null/);
  assert.match(history, /live\?: boolean/);
  assert.match(history, /data-chat-attention=\{attention \?\? undefined\}/);
  assert.match(history, /data-history-attention=\{attention\}/);
  assert.ok(!/data-history-dot/.test(history), "settled rows no longer render a dot");
  assert.match(history, /\{attention \? \(/, "the dot is conditional on attention");
  assert.match(history, /unchecked: "bg-warning"/);
  assert.match(history, /failed: "bg-destructive"/);
  assert.match(history, /running: "bg-primary animate-pulse motion-reduce:animate-none"/);
  assert.match(history, /function historyKindNote/);
  assert.ok(!/historyDotClass/.test(history), "the per-kind dot map is gone");
  assert.match(history, /if \(!chat\.live\) \{/, "live runs do not offer rename/delete actions");
  assert.match(history, /analyse: "chartLine"/);
  assert.match(history, /todos: "listChecks"/);
  assert.match(history, /extract: "quant"/);
});

test("attention markers come only from unfinished or unchecked work", () => {
  assert.match(view, /attention: running \? \("running" as const\) : null/);
  assert.match(view, /attention: toolHistoryAttention\(record\)/);
  assert.match(
    view,
    /const attention: ChatAttention = isActiveRunStatus\(run\.status\)[\s\S]{0,220}?\? "running"[\s\S]{0,220}?\? "failed"[\s\S]{0,220}?\? "cancelled"[\s\S]{0,120}?: "unchecked"/,
  );
  assert.match(
    view,
    /const attention: ChatAttention = isActiveRunStatus\(run\.status\) \? "running" : "unchecked"/,
    "server runs pulse while active and stay flagged as unchecked when finished but unclaimed",
  );
});

test("a pending chat run also shows as a running history dot", () => {
  assert.match(view, /const lastAssistant = \[\.\.\.conversation\.messages\]/);
  assert.match(
    view,
    /const running = Boolean\(lastAssistant\?\.runId && !lastAssistant\.stopped\)/,
  );
  assert.match(
    view,
    /kind: "chat",\s*\n\s*status: running \? \("running" as const\) : undefined,\s*\n\s*attention: running \? \("running" as const\) : null/,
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
