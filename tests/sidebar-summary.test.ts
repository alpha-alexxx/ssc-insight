import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { summarizeSidebar } from "../src/lib/workspace/sidebar-summary-types";

const ROOT = join(import.meta.dirname, "..");
const read = (path: string) => readFileSync(join(ROOT, path), "utf8");

test("sidebar summary combines open tasks and ignores invalid or duplicate plan keys", () => {
  const validTaskKeys = new Set(["d1:0", "d2:0", "d3:0"]);
  const result = summarizeSidebar({
    attempts: 4,
    todoRollup: { todo: 3, inProgress: 2, overdue: 1 },
    schedules: 2,
    completedTaskKeys: ["d1:0", "d1:0", "stale:9", "d3:0"],
    validTaskKeys,
  });

  assert.deepEqual(result, {
    attempts: 4,
    openTasks: 5,
    overdueTasks: 1,
    schedules: 2,
    plan: {
      completedAssignments: 2,
      totalAssignments: 3,
      completionPct: 67,
    },
    storage: null,
  });
});

test("sidebar summary reports real zeroes", () => {
  const result = summarizeSidebar({
    attempts: 0,
    todoRollup: { todo: 0, inProgress: 0, overdue: 0 },
    schedules: 0,
    completedTaskKeys: [],
    validTaskKeys: new Set(),
  });

  assert.deepEqual(result, {
    attempts: 0,
    openTasks: 0,
    overdueTasks: 0,
    schedules: 0,
    plan: {
      completedAssignments: 0,
      totalAssignments: 0,
      completionPct: 0,
    },
    storage: null,
  });
});

test("sidebar summary keeps a configured empty library distinct from unavailable storage", () => {
  const base = {
    attempts: 0,
    todoRollup: { todo: 0, inProgress: 0, overdue: 0 },
    schedules: 0,
    completedTaskKeys: [],
    validTaskKeys: new Set<string>(),
  };

  assert.deepEqual(summarizeSidebar({ ...base, storage: null }).storage, null);
  assert.deepEqual(
    summarizeSidebar({ ...base, storage: { usedBytes: 0, quotaBytes: 5_000_000 } }).storage,
    {
      usedBytes: 0,
      quotaBytes: 5_000_000,
      completionPct: 0,
    },
  );
});

test("sidebar storage percentage is bounded and requires a usable quota", () => {
  const base = {
    attempts: 0,
    todoRollup: { todo: 0, inProgress: 0, overdue: 0 },
    schedules: 0,
    completedTaskKeys: [],
    validTaskKeys: new Set<string>(),
  };

  assert.equal(
    summarizeSidebar({ ...base, storage: { usedBytes: 1_250, quotaBytes: 10_000 } }).storage
      ?.completionPct,
    13,
  );
  assert.equal(
    summarizeSidebar({ ...base, storage: { usedBytes: 12_000, quotaBytes: 10_000 } }).storage
      ?.completionPct,
    100,
  );
  assert.equal(
    summarizeSidebar({ ...base, storage: { usedBytes: 2_000, quotaBytes: 0 } }).storage
      ?.completionPct,
    null,
  );
});

test("sidebar summary queries stay owner-scoped and exclude soft-deleted records", () => {
  const service = read("src/lib/workspace/sidebar-summary.ts");
  const repository = read("src/lib/repository.ts");
  assert.match(service, /import "server-only"/);
  assert.match(service, /countAttempts\(userId\)/);
  assert.match(
    repository,
    /export async function countAttempts\(userId: string\)[\s\S]*?mockAttempt\.count\(\{\s*where: \{ userId, deletedAt: null \}/,
  );
  assert.match(service, /studyPlan\.count\(\{\s*where: \{ userId, deletedAt: null \}/);
  assert.match(service, /todoStats\(userId\)/);
  assert.match(service, /planTaskProgress\.findMany\(\{\s*where: \{ userId, completed: true \}/);
  assert.match(service, /storageLimits\.enabled \? usageFor\(userId\) : null/);
  assert.match(
    read("src/lib/storage/store.ts"),
    /cloudFile\.aggregate\(\{\s*where: \{ userId, deletedAt: null \}/,
  );
  assert.doesNotMatch(
    service,
    /select:\s*\{[^}]*(?:title|notes|email|name)/,
    "the summary never selects personal content",
  );
});

test("the sidebar summary endpoint is private and counts-only", () => {
  const route = read("src/app/api/workspace/sidebar-summary/route.ts");
  const query = read("src/lib/queries/workspace-summary.ts");
  assert.match(route, /defineRoute\(\{ kind: "read" \}/);
  assert.match(route, /getSidebarSummary\(user\.id\)/);
  assert.match(route, /maxAgeSec: 0/);
  assert.match(query, /staleTime: 30_000/);
  assert.match(query, /refetchOnReconnect: true/);
});

test("successful mutations and direct refresh helpers invalidate the live summary", () => {
  assert.match(read("src/lib/query-client.ts"), /onSuccess:[\s\S]*invalidateWorkspaceSummary/);
  for (const path of [
    "src/components/workspace-chrome.tsx",
    "src/components/use-todos-data.tsx",
    "src/components/use-plan-data.ts",
    "src/components/use-plans-data.ts",
    "src/app/(workspace)/trash/_trash/trash-view.tsx",
    "src/app/(workspace)/storage/_storage/storage-view.tsx",
    "src/app/(workspace)/add/_add/add-route.tsx",
    "src/components/shared/files/cloud-upload-provider.tsx",
  ]) {
    assert.match(read(path), /invalidateWorkspaceSummary\((?:queryClient|client)\)/, path);
  }
});
