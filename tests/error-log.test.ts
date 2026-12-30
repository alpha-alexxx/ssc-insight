import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ERROR_LOG_DEFAULT_PAGE_SIZE,
  ERROR_LOG_RETENTION_DAYS,
  errorLogSearchParams,
  parseErrorLogQuery,
  type ErrorLogListParams,
} from "../src/platform/error-log-core";
import {
  errorFingerprint,
  normalizeErrorMessage,
  severityForError,
} from "../src/platform/error-log-fingerprint";
import { serializeErrorLogParams } from "../src/features/diagnostics/queries";

/**
 * Error-log contract tests.
 *
 * The parts that can silently drift are all pure: the query parser, the URL
 * serializer, the fingerprint and the severity mapping. They are asserted here
 * because a wrong fingerprint turns the grouped log into a firehose, and a
 * wrong serializer makes the client's cache key miss the prefetched page.
 */

const BASE: ErrorLogListParams = {
  filters: {},
  page: 1,
  pageSize: ERROR_LOG_DEFAULT_PAGE_SIZE,
  sort: "lastSeenAt",
  dir: "desc",
};

test("empty query yields the documented defaults", () => {
  const parsed = parseErrorLogQuery({});
  assert.equal(parsed.page, 1);
  assert.equal(parsed.pageSize, ERROR_LOG_DEFAULT_PAGE_SIZE);
  assert.equal(parsed.sort, "lastSeenAt");
  assert.equal(parsed.dir, "desc");
  assert.equal(parsed.type, undefined);
  assert.equal(parsed.severity, undefined);
  assert.equal(parsed.resolved, undefined);
});

test("multi filters dedupe, and one surviving value collapses to a scalar", () => {
  assert.equal(parseErrorLogQuery({ type: "server" }).type, "server");

  // Order follows the URL; dedupe removes the repeat. Order-independence for
  // cache identity comes from the key serializer, asserted further down.
  const joined = parseErrorLogQuery({ type: "server,client,server" });
  assert.deepEqual([...(joined.type as string[])].sort(), ["client", "server"]);

  const repeated = parseErrorLogQuery({ severity: ["fatal", "error", "fatal"] });
  assert.deepEqual([...(repeated.severity as string[])].sort(), ["error", "fatal"]);

  // An unknown value is dropped rather than failing the whole request.
  assert.equal(parseErrorLogQuery({ type: "server,not-a-type" }).type, "server");
  assert.equal(parseErrorLogQuery({ type: "nope" }).type, undefined);
});

test("resolved parses from the string form the URL carries", () => {
  assert.equal(parseErrorLogQuery({ resolved: "true" }).resolved, true);
  assert.equal(parseErrorLogQuery({ resolved: "false" }).resolved, false);
  assert.equal(parseErrorLogQuery({ resolved: "maybe" }).resolved, undefined);
});

test("pageSize is clamped and page is floored at 1", () => {
  assert.equal(parseErrorLogQuery({ pageSize: "500" }).pageSize, 100);
  assert.equal(parseErrorLogQuery({ pageSize: "0" }).pageSize, ERROR_LOG_DEFAULT_PAGE_SIZE);
  assert.equal(parseErrorLogQuery({ pageSize: "abc" }).pageSize, ERROR_LOG_DEFAULT_PAGE_SIZE);
  assert.equal(parseErrorLogQuery({ page: "0" }).page, 1);
  assert.equal(parseErrorLogQuery({ page: "3" }).page, 3);
  assert.equal(parseErrorLogQuery({ page: "-2" }).page, 1);
});

test("an invalid sort or dir falls back rather than throwing", () => {
  const parsed = parseErrorLogQuery({ sort: "nonsense", dir: "sideways" });
  assert.equal(parsed.sort, "lastSeenAt");
  assert.equal(parsed.dir, "desc");
});

test("search is trimmed and a blank search becomes absent", () => {
  assert.equal(parseErrorLogQuery({ search: "  timeout  " }).search, "timeout");
  assert.equal(parseErrorLogQuery({ search: "   " }).search, undefined);
  assert.equal(parseErrorLogQuery({ search: "" }).search, undefined);
});

test("malformed date filters are dropped instead of reaching the database", () => {
  // The route feeds `new Date(value)` straight into a Prisma filter; an
  // unreadable value becomes an Invalid Date and fails the whole query.
  assert.equal(parseErrorLogQuery({ dateFrom: "not-a-date" }).dateFrom, undefined);
  assert.equal(parseErrorLogQuery({ dateTo: "2026-02-30" }).dateTo, undefined);
  assert.equal(parseErrorLogQuery({ dateFrom: "2026-13-01" }).dateFrom, undefined);
  // Valid dates, bare or full ISO, survive unchanged.
  assert.equal(parseErrorLogQuery({ dateFrom: "2026-11-01" }).dateFrom, "2026-11-01");
  assert.equal(
    parseErrorLogQuery({ dateTo: "2026-11-30T12:00:00.000Z" }).dateTo,
    "2026-11-30T12:00:00.000Z",
  );
});

test("the URL serializer round-trips through the parser", () => {
  const params: ErrorLogListParams = {
    filters: {
      type: ["server", "api"],
      severity: "fatal",
      resolved: false,
      search: "boom",
      dateFrom: "2026-01-01",
      dateTo: "2026-02-01",
    },
    page: 2,
    pageSize: 50,
    sort: "occurrenceCount",
    dir: "asc",
  };
  const parsed = parseErrorLogQuery(Object.fromEntries(errorLogSearchParams(params).entries()));
  assert.deepEqual([...(parsed.type as string[])].sort(), ["api", "server"]);
  assert.equal(parsed.severity, "fatal");
  assert.equal(parsed.resolved, false);
  assert.equal(parsed.search, "boom");
  assert.equal(parsed.dateFrom, "2026-01-01");
  assert.equal(parsed.dateTo, "2026-02-01");
  assert.equal(parsed.page, 2);
  assert.equal(parsed.pageSize, 50);
  assert.equal(parsed.sort, "occurrenceCount");
  assert.equal(parsed.dir, "asc");
});

test("multi values serialize sorted so an equal selection is one cache key", () => {
  const a = serializeErrorLogParams({ ...BASE, filters: { type: ["server", "api"] } });
  const b = serializeErrorLogParams({ ...BASE, filters: { type: ["api", "server"] } });
  assert.equal(a, b);
});

test("page, filter, sort and direction all change the serialized key", () => {
  const base = serializeErrorLogParams(BASE);
  assert.notEqual(base, serializeErrorLogParams({ ...BASE, page: 2 }));
  assert.notEqual(base, serializeErrorLogParams({ ...BASE, filters: { resolved: true } }));
  assert.notEqual(base, serializeErrorLogParams({ ...BASE, sort: "type" }));
  assert.notEqual(base, serializeErrorLogParams({ ...BASE, dir: "asc" }));
  // A resolved=false filter differs from no filter at all.
  assert.notEqual(
    serializeErrorLogParams({ ...BASE, filters: { resolved: false } }),
    serializeErrorLogParams(BASE),
  );
});

test("the fingerprint ignores the variable parts of a message", () => {
  const a = errorFingerprint({
    type: "api",
    code: "DATABASE_UNAVAILABLE",
    message:
      "Failed to load attempt 3f2b8c1a-1111-4222-8333-444455556666 at 2026-11-30T01:00:00.000Z",
    path: "/api/mock-attempts",
  });
  const b = errorFingerprint({
    type: "api",
    code: "DATABASE_UNAVAILABLE",
    message:
      "Failed to load attempt 99999999-aaaa-bbbb-cccc-dddddddddddd at 2027-01-01T09:30:00.000Z",
    path: "/api/mock-attempts",
  });
  assert.equal(a, b, "the same fault must collapse onto one row");
  assert.equal(a.length, 64);
});

test("the fingerprint separates genuinely different faults", () => {
  const base = errorFingerprint({ type: "api", message: "boom", path: "/a" });
  assert.notEqual(base, errorFingerprint({ type: "client", message: "boom", path: "/a" }));
  assert.notEqual(base, errorFingerprint({ type: "api", message: "bang", path: "/a" }));
  assert.notEqual(base, errorFingerprint({ type: "api", message: "boom", path: "/b" }));
  assert.notEqual(
    base,
    errorFingerprint({ type: "api", code: "P2002", message: "boom", path: "/a" }),
  );
});

test("normalization masks uuids, timestamps, ips and long numbers", () => {
  const normalized = normalizeErrorMessage(
    "Row 3f2b8c1a-1111-4222-8333-444455556666 from 10.1.2.3 at 2026-11-30T01:00:00Z after 1234567890ms",
  );
  assert.ok(!normalized.includes("3f2b8c1a"), "uuid should be masked");
  assert.ok(!normalized.includes("10.1.2.3"), "ip should be masked");
  assert.ok(!normalized.includes("2026-11-30"), "timestamp should be masked");
  assert.ok(!normalized.includes("1234567890"), "long number should be masked");
});

test("severity: request-level 4xx reads as warning, client failures as fatal", () => {
  assert.equal(severityForError("api", "VALIDATION_ERROR"), "warning");
  assert.equal(severityForError("api", "NOT_FOUND"), "warning");
  assert.equal(severityForError("api", "CONFLICT"), "warning");
  assert.equal(severityForError("api", "REQUEST_ERROR"), "warning");
  assert.equal(severityForError("api", "DATABASE_UNAVAILABLE"), "error");
  assert.equal(severityForError("server", undefined), "error");
  assert.equal(severityForError("client", "UNCAUGHT_ERROR"), "fatal");
  // An explicit severity always wins — a handled warning stays a warning.
  assert.equal(severityForError("client", undefined, "warning"), "warning");
});

test("retention stays at ninety days", () => {
  assert.equal(ERROR_LOG_RETENTION_DAYS, 90);
});
