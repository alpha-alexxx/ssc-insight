import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const control = read("src/app/(workspace)/_shell/study-context-control.tsx");

test("exam and tier context uses the same server mutation as Settings", () => {
  assert.match(control, /putScopeRequest\(/);
  assert.match(control, /queryClient\.setQueryData\(examsKeys\.current\(\), fresh\)/);
  assert.match(control, /attemptKeys\.all/);
  assert.match(control, /analyticsKeys\.all/);
  assert.match(control, /aria-label=\{`Change exam and tier\. Current context:/);
  assert.match(control, /\/settings\?section=exams/);
});

test("scope switching appears where records and analysis are shown", () => {
  for (const path of [
    "src/app/(workspace)/dashboard/_dashboard/dashboard-view.tsx",
    "src/app/(workspace)/history/_history/history-route.tsx",
    "src/app/(workspace)/compare/_compare/compare-route.tsx",
    "src/app/(workspace)/performance/_performance/performance-view.tsx",
    "src/app/(workspace)/add/_add/mock-form-v2.tsx",
  ]) {
    assert.match(read(path), /<StudyContextControl\b/, `${path} places context beside its work`);
  }
  assert.doesNotMatch(
    read("src/features/workspace/client/workspace-sidebar.tsx"),
    /putScopeRequest|Exam scope/,
    "the shell no longer duplicates the global switcher",
  );
});
