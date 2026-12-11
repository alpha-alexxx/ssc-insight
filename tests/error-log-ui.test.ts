import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  buildErrorLogUrl,
  formatErrorStamp,
  parseErrorSort,
  selectedOnPage,
  togglePageSelection,
} from "../src/app/(workspace)/error-log/_error-log/error-log-model";
import { ErrorLogTable } from "../src/app/(workspace)/error-log/_error-log/error-log-table";
import {
  parseErrorLogQuery,
  type ErrorLogItem,
  type ErrorLogListParams,
} from "../src/lib/error-log-core";

const params: ErrorLogListParams = {
  filters: {},
  page: 1,
  pageSize: 25,
  sort: "lastSeenAt",
  dir: "desc",
};

test("error-log loading geometry shares the responsive ledger breakpoint and its data columns", () => {
  const loader = readFileSync(
    new URL("../src/app/(workspace)/error-log/_error-log/error-log-skeleton.tsx", import.meta.url),
    "utf8",
  );
  assert.match(loader, /@min-\[46rem\]:flex/);
  assert.match(loader, /occurrences/);
  assert.match(loader, /actions/);
  assert.doesNotMatch(loader, /@3xl/);
});

test("error sort rejects unsupported and incomplete values instead of sending a different server order", () => {
  assert.equal(parseErrorSort("code:asc"), null);
  assert.equal(parseErrorSort("lastSeenAt:sideways"), null);
  assert.equal(parseErrorSort("severity"), null);
  assert.equal(parseErrorSort("type:asc:desc"), null);
  assert.deepEqual(parseErrorSort("severity:desc"), { sort: "severity", dir: "desc" });
  assert.deepEqual(parseErrorSort("firstSeenAt:asc"), { sort: "firstSeenAt", dir: "asc" });
});

test("error log URL preserves custom page size, false status and multi filters through reload", () => {
  const url = buildErrorLogUrl({
    ...params,
    page: 3,
    pageSize: 50,
    sort: "occurrenceCount",
    dir: "asc",
    filters: {
      resolved: false,
      type: ["server", "api"],
      severity: ["warning", "fatal"],
      search: "request /api/tasks?x=1&y=2",
      dateFrom: "2026-11-01",
      dateTo: "2026-11-30",
    },
  });
  const query = new URL(url, "https://example.test").searchParams;
  assert.equal(query.get("pageSize"), "50");
  assert.equal(query.get("type"), "api,server");
  assert.equal(query.get("severity"), "fatal,warning");
  const restored = parseErrorLogQuery(Object.fromEntries(query));
  assert.equal(restored.resolved, false);
  assert.equal(restored.search, "request /api/tasks?x=1&y=2");
  assert.equal(restored.page, 3);
  assert.equal(restored.pageSize, 50);
  assert.equal(restored.sort, "occurrenceCount");
  assert.equal(restored.dir, "asc");
  assert.equal(restored.dateFrom, "2026-11-01");
  assert.equal(restored.dateTo, "2026-11-30");
  assert.equal(buildErrorLogUrl(params), "/error-log");
});

test("visible error selection drops stale and duplicate IDs without reordering server rows", () => {
  const items = [{ id: "second" }, { id: "first" }];
  assert.deepEqual(selectedOnPage(["first", "gone", "first", "second"], items), [
    "first",
    "second",
  ]);
  assert.deepEqual(items, [{ id: "second" }, { id: "first" }]);
  assert.deepEqual(selectedOnPage(["gone"], items), []);
});

test("page select-all cannot retain hidden selections or duplicate selected rows", () => {
  assert.deepEqual(togglePageSelection(["hidden", "b"], ["a", "b"], true), ["a", "b"]);
  assert.deepEqual(togglePageSelection(["a", "b"], ["a", "b"], false), []);
  assert.deepEqual(togglePageSelection(["hidden"], [], true), []);
});

test("diagnostic timestamps consistently display IST across a UTC day boundary", () => {
  assert.equal(formatErrorStamp("2026-11-30T20:00:00.000Z"), "1 Dec 2026, 01:30 AM IST");
  assert.equal(formatErrorStamp("not-a-date"), "—");
});

function row(
  overrides: Partial<ErrorLogItem> & Pick<ErrorLogItem, "id" | "message">,
): ErrorLogItem {
  return {
    type: "api",
    severity: "error",
    code: null,
    stackTrace: null,
    requestPath: null,
    requestMethod: null,
    userAgent: null,
    fingerprint: "fp",
    occurrenceCount: 1,
    firstSeenAt: "2026-11-30T20:00:00.000Z",
    lastSeenAt: "2026-11-30T20:00:00.000Z",
    resolved: false,
    resolvedAt: null,
    resolvedBy: null,
    ...overrides,
  };
}

test("the ledger identifies each failure, keeps server order and offers one real detail control per row", () => {
  const html = renderToStaticMarkup(
    createElement(ErrorLogTable, {
      items: [
        row({
          id: "b",
          message: "Second failure",
          requestPath: "/api/tasks",
          requestMethod: "POST",
          occurrenceCount: 1,
        }),
        row({ id: "a", message: "First failure", severity: "warning", code: "VALIDATION_ERROR" }),
      ],
      selectedIds: [],
      onSelectedChange: () => {},
      sort: "lastSeenAt",
      dir: "desc",
      onSortChange: () => {},
      onOpenDetail: () => {},
      isPlaceholderData: false,
    }),
  );

  // Identity first: the message, its request and its code are all readable.
  assert.ok(html.includes("Second failure"));
  assert.ok(html.includes("POST /api/tasks"));
  assert.ok(html.includes("VALIDATION_ERROR"));
  // Server order is untouched — the second row is not re-sorted by id.
  assert.ok(html.indexOf("Second failure") < html.indexOf("First failure"));
  // One real, named control per row, never a click-delegated row.
  assert.equal(html.match(/aria-label="View details for /g)?.length, 2);
  assert.equal(html.match(/<span>View details<\/span>/g)?.length, 2);
  // An occurrence count of one still prints as one, not as a blank.
  assert.ok(html.includes(">1<"));
});

test("only the active supported column advertises an aria-sort state", () => {
  const html = renderToStaticMarkup(
    createElement(ErrorLogTable, {
      items: [row({ id: "a", message: "Only failure" })],
      selectedIds: [],
      onSelectedChange: () => {},
      sort: "occurrenceCount",
      dir: "asc",
      onSortChange: () => {},
      onOpenDetail: () => {},
      isPlaceholderData: false,
    }),
  );
  assert.equal(html.match(/aria-sort=/g)?.length, 1);
  assert.ok(html.includes('aria-sort="ascending"'));
  assert.ok(html.includes("<caption"));
});
