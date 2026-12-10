import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { Skeleton } from "../src/components/skeleton";
import { DataPanel } from "../src/app/(workspace)/settings/_settings/data-panel";
import type { BackupPreview } from "../src/lib/backup";

test("skeleton utility sizes are not overridden by default inline dimensions", () => {
  const html = renderToStaticMarkup(createElement(Skeleton, { className: "h-64 w-28" }));
  assert.match(html, /h-64/);
  assert.match(html, /w-28/);
  assert.doesNotMatch(html, /style="[^"]*(?:height|width):/);
  const explicit = renderToStaticMarkup(
    createElement(Skeleton, { width: 144, height: 48, style: { height: 60 } }),
  );
  assert.match(explicit, /width:144px/);
  assert.match(explicit, /height:60px/);
});

const noop = () => {};
const preview: BackupPreview = {
  mode: "merge",
  formatVersion: 7,
  legacy: false,
  exportedAt: null,
  total: 0,
  subjectResults: 0,
  importable: 0,
  skippedDuplicates: 0,
  conflicts: 0,
  existingTargetCount: 0,
  willDelete: 0,
  settings: { available: false, applied: false, changed: false },
  planner: {
    planTasks: 0,
    planDays: 0,
    personalTasks: 0,
    todoGroups: 0,
    plans: 0,
    planItems: 0,
    existingPlanTasks: 0,
    existingPlanDays: 0,
    existingPersonalTasks: 0,
  },
  samples: { skippedDuplicates: [], conflicts: [] },
  warnings: [],
  previewFingerprint: "preview",
};

function panel(incoming: BackupPreview) {
  return renderToStaticMarkup(
    createElement(DataPanel, {
      onDownload: noop,
      fileInput: createElement("div", { "data-backup-dropzone": true }),
      backup: {
        preview: incoming,
        backupName: "study.json",
        importMode: "merge",
        changeImportMode: noop,
        applyTarget: false,
        applyJournal: !!incoming.journal?.selected,
        changeApplyJournal: noop,
        changeApplyTarget: noop,
        safetyDownloaded: false,
        downloadSafetyBackup: async () => {},
        resetImport: noop,
        commitImport: async () => {},
      },
      busy: false,
      onOpenReplace: noop,
    }),
  );
}

function importButton(html: string, label: string) {
  const button = [...html.matchAll(/<button\b[^>]*>[\s\S]*?<\/button>/g)].find(([markup]) =>
    markup.includes(label),
  );
  assert.ok(button, `missing ${label} button`);
  return button[0];
}

test("backup import uses one picker and accepts planner-only data", () => {
  const html = panel({ ...preview, planner: { ...preview.planner, plans: 1, planItems: 3 } });
  assert.equal((html.match(/data-backup-dropzone/g) ?? []).length, 1);
  assert.doesNotMatch(html, /Choose backup file/);
  assert.doesNotMatch(importButton(html, "Import selected data"), /\sdisabled=""/);
});

test("journal-only imports require selection before enabling Apply", () => {
  const journal = { available: true, selected: true, entries: 1, capsules: 0, conflicts: 0 };
  const selected = panel({ ...preview, journal });
  assert.doesNotMatch(importButton(selected, "Import selected data"), /\sdisabled=""/);
  const unselected = panel({ ...preview, journal: { ...journal, selected: false } });
  assert.match(importButton(unselected, "Nothing to import"), /\sdisabled=""/);
  assert.match(unselected, /Existing dates and letters are always kept/);
});
