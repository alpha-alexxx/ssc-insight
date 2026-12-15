import assert from "node:assert/strict";
import { test } from "node:test";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import { JournalSaveQueue } from "../src/lib/journal/save-queue";
import {
  EMPTY_JOURNAL,
  assertJournalDate,
  capsuleIsDue,
  journalContentSchema,
  journalHasContent,
  normalizeQuestion,
  questionTooSimilar,
  summarizeJournal,
} from "../src/lib/journal/core";
import { legacyJournalBackupSchema } from "../src/lib/journal/backup-core";
import * as dates from "../src/lib/journal/dates";
import * as core from "../src/lib/journal/core";
import * as crypto from "../src/lib/journal/crypto-core";
import { JOURNAL_PROMPTS } from "../src/lib/journal/prompts";
import { istDateKey } from "../src/lib/format";
import * as format from "../src/lib/format";
import * as trash from "../src/lib/trash-core";
import { buildBackup, parseBackup, parseImportRequest } from "../src/lib/backup";
import { EMPTY_TARGETS } from "../src/lib/target-settings";
import type { JournalEntry as EntryView } from "../src/lib/journal/core";

const ring = { active: "a", keys: { a: randomBytes(32).toString("hex") } };
const ctx = ["alice", "entry", JSON.stringify(["record", "2000-01-01"])] as const;
test("journal AEAD uses fresh nonces and binds owner, record, purpose, and dates", () => {
  const a = crypto.encryptJournal("private", ring, ...ctx),
    b = crypto.encryptJournal("private", ring, ...ctx);
  assert.notEqual(a, b);
  assert.equal(crypto.decryptJournal(a, ring, ...ctx), "private");
  for (const altered of [
    ["bob", ctx[1], ctx[2]],
    [ctx[0], "capsule", ctx[2]],
    [ctx[0], ctx[1], "different-record-or-date"],
  ]) {
    assert.throws(
      () => crypto.decryptJournal(a, ring, altered[0], altered[1], altered[2]),
      crypto.JournalCryptoError,
    );
  }
  const parts = a.split(".");
  parts[4] = Buffer.from("tampered").toString("base64url");
  assert.throws(
    () => crypto.decryptJournal(parts.join("."), ring, ...ctx),
    crypto.JournalCryptoError,
  );
  assert.throws(() =>
    crypto.decryptJournal(a, { active: "b", keys: { b: randomBytes(32).toString("hex") } }, ...ctx),
  );
});
test("rotation retains old reads and writes with the new active key", () => {
  const old = crypto.encryptJournal("before", ring, ...ctx),
    rotated = { active: "b", keys: { ...ring.keys, b: randomBytes(32).toString("hex") } };
  assert.equal(crypto.decryptJournal(old, rotated, ...ctx), "before");
  assert.match(crypto.encryptJournal("after", rotated, ...ctx), /^v1\.b\./);
  for (const bad of [undefined, "{}", JSON.stringify({ active: "a", keys: { a: "short" } })])
    assert.throws(() => crypto.parseJournalKeyRing(bad));
});
test("rating zero is meaningful, blank stays blank, invalid moods and ratings are refused", () => {
  assert.equal(journalHasContent(EMPTY_JOURNAL), false);
  assert.equal(journalHasContent({ ...EMPTY_JOURNAL, rating: 0 }), true);
  assert.equal(journalContentSchema.parse({ ...EMPTY_JOURNAL, rating: 0 }).rating, 0);
  for (const rating of [-1, 11, 1.5, "5"])
    assert.equal(journalContentSchema.safeParse({ ...EMPTY_JOURNAL, rating }).success, false);
  assert.equal(
    journalContentSchema.safeParse({ ...EMPTY_JOURNAL, mood: "invented" }).success,
    false,
  );
  assert.equal(
    journalContentSchema.safeParse({ ...EMPTY_JOURNAL, thoughts: "x".repeat(20_001) }).success,
    false,
  );
});
test("IST dates, future rejection, release boundaries, and leap days", () => {
  assert.equal(istDateKey("2026-12-07T18:29:59Z"), "2026-12-07");
  assert.equal(istDateKey("2026-12-07T18:30:00Z"), "2026-12-08");
  assert.equal(assertJournalDate("2024-02-29", "2026-12-08"), "2024-02-29");
  assert.throws(() => assertJournalDate("2025-02-29", "2026-12-08"));
  assert.throws(() => assertJournalDate("2026-12-09", "2026-12-08"));
  assert.equal(capsuleIsDue("2026-12-09", "2026-12-08"), false);
  assert.equal(capsuleIsDue("2026-12-08", "2026-12-08"), true);
});
test("wellbeing averages omit missing values and moods remain categorical", () => {
  const summary = summarizeJournal([
    { date: "2000-01-01", rating: 0, mood: "sad" },
    { date: "2000-01-02", rating: null, mood: "calm" },
    { date: "2000-01-03", rating: 10, mood: "calm" },
  ]);
  assert.equal(summary.average, 5);
  assert.equal(summary.ratedDays, 2);
  assert.deepEqual(summary.moodCounts, { sad: 1, calm: 2 });
  assert.equal(summarizeJournal([]).average, null);
});
test("400 distinct reviewed prompt intents and normalized wording", () => {
  assert.equal(JOURNAL_PROMPTS.length, 400);
  assert.equal(new Set(JOURNAL_PROMPTS.map((p) => p.id)).size, 400);
  assert.equal(new Set(JOURNAL_PROMPTS.map((p) => normalizeQuestion(p.question))).size, 400);
  assert.ok(JOURNAL_PROMPTS.every((p) => p.question.length <= 180 && p.question.endsWith("?")));
  assert.equal(
    questionTooSimilar("Which small comfort helped you recharge?", [
      "WHICH small comfort helped you recharge!",
    ]),
    true,
  );
  assert.equal(
    questionTooSimilar("Which conversation would you continue?", [
      "What made the evening sky memorable?",
    ]),
    false,
  );
});
function entry(thoughts: string, version: number): EntryView {
  return {
    ...EMPTY_JOURNAL,
    id: "entry",
    date: "2000-01-01",
    thoughts,
    version,
    updatedAt: new Date().toISOString(),
  };
}
test("save queue serializes writes and preserves typing made during a save", async () => {
  const calls: { text: string; version: number }[] = [],
    resolvers: ((e: EntryView) => void)[] = [];
  const q = new JournalSaveQueue({ ...EMPTY_JOURNAL }, 0, async (content, version) => {
    calls.push({ text: content.thoughts, version });
    return new Promise((resolve) => resolvers.push(resolve));
  });
  q.edit({ ...EMPTY_JOURNAL, thoughts: "first" });
  const first = q.flush();
  q.edit({ ...EMPTY_JOURNAL, thoughts: "newer" });
  assert.equal(q.flush(), first);
  assert.equal(calls.length, 1);
  resolvers[0](entry("first", 1));
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(calls, [
    { text: "first", version: 0 },
    { text: "newer", version: 1 },
  ]);
  resolvers[1](entry("newer", 2));
  assert.equal(await first, true);
  assert.equal(q.snapshot().dirty, false);
  assert.equal(q.snapshot().version, 2);
});
test("failed saves retain drafts; conflicts pause automatic overwrite", async () => {
  let count = 0;
  const q = new JournalSaveQueue({ ...EMPTY_JOURNAL }, 0, async () => {
    count++;
    throw Object.assign(new Error("conflict"), { status: 409 });
  });
  q.edit({ ...EMPTY_JOURNAL, thoughts: "keep me" });
  assert.equal(await q.flush(), false);
  q.edit({ ...EMPTY_JOURNAL, thoughts: "still mine" });
  assert.equal(await q.flush(), false);
  assert.equal(count, 1);
  assert.equal(q.snapshot().dirty, true);
  let fail = true;
  const retry = new JournalSaveQueue({ ...EMPTY_JOURNAL }, 0, async (c) => {
    if (fail) throw new Error("offline");
    return entry(c.thoughts, 1);
  });
  retry.edit({ ...EMPTY_JOURNAL, thoughts: "retry" });
  assert.equal(await retry.flush(), false);
  fail = false;
  assert.equal(await retry.flush(), true);
});

type Row = Record<string, unknown>;
function fakeDatabase(metrics = { reads: 0 }) {
  const tables: {
    entries: Row[];
    capsules: Row[];
    questions: Row[];
    collections: Row[];
    checkins: Row[];
  } = { entries: [], capsules: [], questions: [], collections: [], checkins: [] };
  const matches = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([key, value]) => {
      if (
        ["userId_date", "userId_collectionId_date", "userId_id", "userId_portableId"].includes(key)
      )
        return matches(row, value as Row);
      if (key === "OR") return (value as Row[]).some((v) => matches(row, v));
      if (value && typeof value === "object" && !(value instanceof Date)) {
        const v = value as Row;
        if ("lt" in v && !(String(row[key]) < String(v.lt))) return false;
        if ("endsWith" in v && !String(row[key]).endsWith(String(v.endsWith))) return false;
        if ("not" in v && row[key] === v.not) return false;
        if ("lte" in v && !(String(row[key]) <= String(v.lte))) return false;
        if ("gte" in v && !(String(row[key]) >= String(v.gte))) return false;
        if ("in" in v && !(v.in as unknown[]).includes(row[key])) return false;
        return true;
      }
      return row[key] === value;
    });
  const table = (rows: Row[], kind: string) => ({
    groupBy: async ({ by, where }: { by: string[]; where: Row }) => {
      metrics.reads++;
      const key = by[0];
      const results = new Map<string, number>();
      for (const row of rows.filter((item) => matches(item, where))) {
        const value = String(row[key]);
        results.set(value, (results.get(value) ?? 0) + 1);
      }
      return Array.from(results, ([value, count]) => ({ [key]: value, _count: { _all: count } }));
    },
    findUnique: async ({ where }: { where: Row }) => {
      metrics.reads++;
      const row = rows.find((r) => matches(r, where));
      return row ? { ...row } : null;
    },
    findFirst: async ({ where }: { where: Row }) => {
      metrics.reads++;
      const row = rows.find((r) => matches(r, where));
      return row ? { ...row } : null;
    },
    findMany: async ({
      where,
      orderBy,
      take,
    }: {
      where: Row;
      orderBy?: Row | Row[];
      take?: number;
    }) => {
      metrics.reads++;
      let result = rows.filter((r) => matches(r, where)).map((r) => ({ ...r }));
      for (const o of [
        ...(Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []),
      ].reverse()) {
        const [key, dir] = Object.entries(o)[0];
        result = result.sort(
          (a, b) => String(a[key]).localeCompare(String(b[key])) * (dir === "desc" ? -1 : 1),
        );
      }
      return result.slice(0, take);
    },
    create: async ({ data }: { data: Row }) => {
      if (
        rows.some(
          (r) =>
            r.userId === data.userId &&
            (kind === "capsules"
              ? !!data.portableId && r.portableId === data.portableId
              : kind === "collections"
                ? r.id === data.id
                : r.date === data.date &&
                  (kind !== "entries" || r.collectionId === (data.collectionId ?? "personal"))),
        )
      )
        throw Object.assign(new Error("duplicate"), { code: "P2002" });
      const row = {
        id: randomBytes(8).toString("hex"),
        version: 1,
        createdAt: new Date(),
        updatedAt: new Date(),
        deletedAt: null,
        openedAt: null,
        ...(kind === "entries" ? { collectionId: "personal" } : {}),
        ...data,
      };
      rows.push(row);
      return { ...row };
    },
    createMany: async ({ data }: { data: Row[] }) => {
      let count = 0;
      for (const row of data)
        if (
          !rows.some(
            (r) =>
              r.userId === row.userId &&
              (kind === "capsules"
                ? !!row.portableId && r.portableId === row.portableId
                : kind === "collections"
                  ? r.id === row.id
                  : r.date === row.date &&
                    (kind !== "entries" || r.collectionId === (row.collectionId ?? "personal"))),
          )
        ) {
          rows.push({
            id: randomBytes(8).toString("hex"),
            createdAt: new Date(),
            version: 1,
            deletedAt: null,
            openedAt: null,
            updatedAt: new Date(),
            ...(kind === "entries" ? { collectionId: "personal" } : {}),
            ...row,
          });
          count++;
        }
      return { count };
    },
    upsert: async ({ where, create, update }: { where: Row; create: Row; update: Row }) => {
      const row = rows.find((r) => matches(r, where));
      if (row) {
        Object.assign(row, update);
        return { ...row };
      }
      const next = { createdAt: new Date(), updatedAt: new Date(), ...create };
      rows.push(next);
      return { ...next };
    },
    updateMany: async ({ where, data }: { where: Row; data: Row }) => {
      let count = 0;
      for (const row of rows.filter((r) => matches(r, where))) {
        for (const [key, value] of Object.entries(data)) {
          row[key] =
            value && typeof value === "object" && "increment" in value
              ? Number(row[key]) + Number(value.increment)
              : value;
        }
        count++;
      }
      return { count };
    },
  });
  const db = {
    journalEntry: table(tables.entries, "entries"),
    journalCapsule: table(tables.capsules, "capsules"),
    journalQuestion: table(tables.questions, "questions"),
    journalCollection: table(tables.collections, "collections"),
    journalCheckin: table(tables.checkins, "checkins"),
  };
  let tail = Promise.resolve();
  const database = {
    ...db,
    $executeRaw: async () => 0,
    $transaction: <T>(
      run: (tx: typeof db & { $executeRaw: () => Promise<number> }) => Promise<T>,
    ) => {
      const next = tail.then(() => run({ ...db, $executeRaw: async () => 0 }));
      tail = next.then(
        () => undefined,
        () => undefined,
      );
      return next;
    },
  };
  return { tables, db: database };
}
class RequestError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
function serviceHarness(metrics = { reads: 0, decryptions: 0 }) {
  const { tables, db } = fakeDatabase(metrics);
  const code = ts.transpileModule(readFileSync("src/lib/journal/service.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  const backupModule = { exports: {} };
  const required: Record<string, unknown> = {
    "server-only": {},
    "node:crypto": createRequire(import.meta.url)("node:crypto"),
    zod: { z },
    "../db": { database: () => db },
    "../env": { serverEnv: () => ({ JOURNAL_ENCRYPTION_KEYS: JSON.stringify(ring) }) },
    "../api": { RequestError },
    "../format": format,
    "../trash-core": trash,
    "./dates": dates,
    "./core": core,
    "./crypto-core": {
      ...crypto,
      decryptJournal(...args: Parameters<typeof crypto.decryptJournal>) {
        metrics.decryptions++;
        return crypto.decryptJournal(...args);
      },
    },
    "./service": compiled.exports,
    "./backup": backupModule.exports,
  };
  const wrapper = vm.runInThisContext("(function(require,module,exports){" + code + "\n})");
  wrapper(
    (name: string) => {
      if (!(name in required)) throw new Error("Unexpected dependency " + name);
      return required[name];
    },
    compiled,
    compiled.exports,
  );
  const backupCode = ts.transpileModule(readFileSync("src/lib/journal/backup.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInThisContext("(function(require,module,exports){" + backupCode + "\n})")(
    (name: string) => {
      if (!(name in required)) throw new Error("Unexpected dependency " + name);
      return required[name];
    },
    backupModule,
    backupModule.exports,
  );
  // Source is compiled in memory; no production provider, credentials, or DB is used.
  return { tables, db, service: compiled.exports as typeof import("../src/lib/journal/service") };
}
test("writing-only prefetch preserves the day and collections on a 90-day fixture", async (context) => {
  const metrics = { reads: 0, decryptions: 0 };
  const { service } = serviceHarness(metrics);
  const today = "2000-12-15";
  const user = "synthetic";
  for (let offset = 0; offset < 90; offset++) {
    const date = istDateKey(new Date(Date.parse(today) - offset * 86400000));
    await service.saveJournalEntry(user, {
      ...EMPTY_JOURNAL,
      date,
      version: 0,
      thoughts: "Practice and review. ".repeat(18),
    });
    await service.saveJournalCheckin(user, {
      ...core.EMPTY_CHECKIN,
      date,
      version: 0,
      rating: offset % 11,
      mood: "calm",
    });
  }
  const writing = () => [
    service.loadJournalDay(user, today, "personal", "writer"),
    service.loadCollections(user),
  ];
  const overview = () => [
    service.loadCollections(user),
    service.loadJournalOverview(user, today, "personal"),
    service.loadJournalActivity(user, "2000-12-01", today),
  ];
  const full = () => [
    service.loadJournalDay(user, today),
    service.loadCollections(user),
    service.listCapsules(user),
    service.loadJournalSummary(user, 30, today),
    service.loadJournalSummary(user, 90, today),
  ];
  assert.deepEqual((await Promise.all(full())).slice(0, 2), await Promise.all(writing()));
  const samples = new Map([full, writing, overview].map((run) => [run, [] as number[]]));
  for (let index = 0; index < 110; index++) {
    for (const run of index % 2 ? [writing, full, overview] : [overview, full, writing]) {
      metrics.reads = metrics.decryptions = 0;
      const start = performance.now();
      await Promise.all(run());
      const elapsed = performance.now() - start;
      const times = samples.get(run)!;
      if (index >= 10) times.push(elapsed);
      if (index === 109) {
        times.sort((first, second) => first - second);
        context.diagnostic(
          `${run.name} · ${metrics.reads} reads · ${metrics.decryptions} decryptions · p50 ${times[49].toFixed(3)} ms · p95 ${times[94].toFixed(3)} ms`,
        );
        if (run === writing) {
          assert.ok(metrics.reads <= 6);
          assert.ok(metrics.decryptions <= 2);
        }
      }
    }
  }
});
test("real journal service encrypts fields, scopes owners, and rejects stale concurrent writes", async () => {
  const { service: s, tables } = serviceHarness();
  const written = await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "private words",
    mood: "calm",
    rating: 0,
    date: "2000-01-01",
    version: 0,
  });
  assert.equal(written?.version, 1);
  assert.equal(JSON.stringify(tables.entries).includes("private words"), false);
  assert.equal((await s.loadJournalDay("bob", "2000-01-01")).entry, null);
  await assert.rejects(
    () => s.saveJournalEntry("alice", { ...EMPTY_JOURNAL, date: "2000-01-01", version: 0 }),
    (e) => e instanceof RequestError && e.status === 409,
  );
  const writes = await Promise.allSettled([
    s.saveJournalEntry("alice", {
      ...EMPTY_JOURNAL,
      thoughts: "one",
      date: "2000-01-01",
      version: 1,
    }),
    s.saveJournalEntry("alice", {
      ...EMPTY_JOURNAL,
      thoughts: "two",
      date: "2000-01-01",
      version: 1,
    }),
  ]);
  assert.equal(writes.filter((r) => r.status === "fulfilled").length, 1);
});
test("sealed letter service refuses early and foreign reads and reveals due letters only explicitly", async () => {
  const { service: s, tables } = serviceHarness();
  const id = "capsule";
  const opensOn = "2999-01-01",
    date = "2000-01-01";
  tables.capsules.push({
    id,
    userId: "alice",
    date,
    opensOn,
    deletedAt: null,
    openedAt: null,
    ciphertext: crypto.encryptJournal(
      "secret letter",
      ring,
      "alice",
      "capsule",
      s.capsuleBinding(id, date, opensOn),
    ),
  });
  const day = await s.loadJournalDay("alice", date);
  assert.equal(JSON.stringify(day).includes("secret letter"), false);
  await assert.rejects(
    () => s.openCapsule("alice", id),
    (e) => e instanceof RequestError && e.status === 403,
  );
  await assert.rejects(
    () => s.openCapsule("bob", id),
    (e) => e instanceof RequestError && e.status === 404,
  );
  await assert.rejects(
    () => s.deleteCapsule("bob", id),
    (e) => e instanceof RequestError && e.status === 404,
  );
  tables.capsules[0].opensOn = "2001-01-01";
  await assert.rejects(() => s.openCapsule("alice", id)); // changing a date cannot bypass the seal
  tables.capsules[0].ciphertext = crypto.encryptJournal(
    "due letter",
    ring,
    "alice",
    "capsule",
    s.capsuleBinding(id, date, "2001-01-01"),
  );
  assert.equal((await s.openCapsule("alice", id)).letter, "due letter");
});
test("portable capsules hide letter and date, reject tampering, and rebind to the destination owner", async () => {
  const { service: s, tables, db } = serviceHarness();
  const date = "2000-01-01",
    opensOn = "2999-01-01",
    id = "letter";
  tables.capsules.push({
    id,
    userId: "alice",
    date,
    opensOn,
    deletedAt: null,
    ciphertext: crypto.encryptJournal(
      "capsule secret",
      ring,
      "alice",
      "capsule",
      s.capsuleBinding(id, date, opensOn),
    ),
  });
  const backup = await s.exportJournal("alice");
  assert.equal(JSON.stringify(backup).includes("capsule secret"), false);
  assert.equal(JSON.stringify(backup).includes("2999-01-01"), false);
  assert.equal(JSON.stringify(backup).includes("alice"), false);
  assert.equal(s.decodePortableCapsule(backup.capsules[0]).opensOn, opensOn);
  assert.throws(() => s.decodePortableCapsule({ ...backup.capsules[0], date: "2000-01-02" }));
  await s.importJournal(db as never, "bob", backup);
  const bob = tables.capsules.find((r) => r.userId === "bob")!;
  assert.notEqual(bob.ciphertext, tables.capsules[0].ciphertext);
  await assert.rejects(
    () => s.openCapsule("bob", String(bob.id)),
    (e) => e instanceof RequestError && e.status === 403,
  );
  const again = await s.importJournal(db as never, "bob", backup);
  assert.equal(again.capsules, 0);
  assert.equal(again.conflicts, 1);
});
test("deleted content stays encrypted and question history survives entry deletion", async () => {
  const { service: s, tables } = serviceHarness();
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "trash secret",
    date: "2000-01-01",
    version: 0,
  });
  tables.questions.push({
    userId: "alice",
    date: "2000-01-01",
    text: "What matters today?",
    source: "library",
    intentId: "value-1",
    status: "ready",
  });
  await s.deleteJournalEntry("alice", "2000-01-01", 1);
  const day = await s.loadJournalDay("alice", "2000-01-01");
  assert.equal(day.trashed, true);
  assert.equal(day.entry, null);
  assert.equal(day.question?.text, "What matters today?");
  assert.equal(JSON.stringify(tables.entries).includes("trash secret"), false);
});
test("v7 journal backup is opt-in, validates fields, preserves v6 compatibility and requires import selection", () => {
  const backup = buildBackup(
    [],
    {
      activeExamId: "cgl",
      activeTierId: "tier2",
      enabledTiers: ["cgl:tier2"],
      targets: EMPTY_TARGETS,
    },
    [],
  );
  assert.equal(backup.formatVersion, 8);
  assert.equal("journal" in backup, false);
  assert.equal(parseBackup({ ...backup, formatVersion: 6 }).version, 6);
  const withJournal = {
    ...backup,
    formatVersion: 7,
    journal: {
      entries: [{ thoughts: "", answer: "", mood: null, rating: 0, date: "2000-01-01" }],
      questions: [],
      capsules: [],
    },
  };
  assert.equal(parseBackup(withJournal).journal?.checkins[0].rating, 0);
  assert.equal(parseImportRequest({ backup: withJournal }).options.applyJournal, false);
  assert.equal(
    parseImportRequest({ backup: withJournal, applyJournal: true }).options.applyJournal,
    true,
  );
  assert.equal(
    legacyJournalBackupSchema.safeParse({
      ...withJournal.journal,
      entries: [withJournal.journal.entries[0], withJournal.journal.entries[0]],
    }).success,
    false,
  );
});

function questionHarness(options: { fail?: boolean; configured?: boolean; block?: boolean } = {}) {
  const { tables, db: base } = fakeDatabase();
  let tail = Promise.resolve(),
    calls = 0;
  let release: (() => void) | undefined;
  const gate = options.block
    ? new Promise<void>((resolve) => {
        release = resolve;
      })
    : Promise.resolve();
  const inputs: unknown[] = [];
  const questionTable = {
    ...base.journalQuestion,
    create: async ({ data }: { data: Row }) =>
      base.journalQuestion.create({
        data: { status: "pending", source: "library", assignedAt: new Date(), ...data },
      }),
    findMany: async ({ where }: { where: Row }) =>
      tables.questions
        .filter(
          (q) =>
            q.userId === where.userId &&
            (!where.assignedAt ||
              new Date(q.assignedAt as string).getTime() >=
                new Date((where.assignedAt as Row).gte as string).getTime()),
        )
        .map((q) => ({ ...q })),
    update: async ({ where, data }: { where: Row; data: Row }) => {
      await base.journalQuestion.updateMany({ where, data });
      return base.journalQuestion.findUnique({ where });
    },
    findUniqueOrThrow: async ({ where }: { where: Row }) => {
      const row = await base.journalQuestion.findUnique({ where });
      if (!row) throw new Error("missing");
      return row;
    },
  };
  const tx = { journalQuestion: questionTable, $executeRaw: async () => 0 };
  const db = {
    ...tx,
    $transaction: async (fn: (transaction: typeof tx) => Promise<unknown>) => {
      const result = tail.then(() => fn(tx));
      tail = result.then(
        () => {},
        () => {},
      );
      return result;
    },
  };
  const code = ts.transpileModule(readFileSync("src/lib/journal/questions.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  const dependencies: Record<string, unknown> = {
    "server-only": {},
    "node:crypto": createRequire(import.meta.url)("node:crypto"),
    "../db": { database: () => db },
    "../api": { RequestError },
    "../ai/resolve": {
      resolveAiConfig: async () =>
        options.configured === false
          ? null
          : {
              source: "user",
              config: { model: "fixture", provider: "fixture", protocol: "fixture" },
            },
    },
    "../ai/provider": {
      createAiProvider: () => ({
        complete: async (input: { messages: { content: string }[] }) => {
          calls++;
          inputs.push(input);
          await gate;
          if (options.fail) throw new Error("provider failed");
          return {
            text: input.messages[1].content,
            usage: { inputTokens: 12, outputTokens: 15, totalTokens: 27, estimated: false },
            providerCalls: 1,
          };
        },
      }),
    },
    "../ai/server": { aiLimits: () => ({}) },
    "../ai/usage": {
      reserveAiUsage: async () => ({ id: "usage", reservedTokens: 800 }),
      settleSafely: async () => true,
    },
    "../rate-limit": {
      consumeRateLimit: async () => ({ outcome: "allowed" }),
      requestIdentity: () => ({}),
    },
    "./prompts": { JOURNAL_PROMPTS },
    "./core": core,
    "./service": { journalKeys: () => ring },
  };
  const wrapper = vm.runInThisContext("(function(require,module,exports){" + code + "\n})");
  wrapper(
    (name: string) => {
      if (!(name in dependencies)) throw new Error("Unexpected dependency " + name);
      return dependencies[name];
    },
    compiled,
    compiled.exports,
  );
  return {
    service: compiled.exports as typeof import("../src/lib/journal/questions"),
    tables,
    inputs,
    get calls() {
      return calls;
    },
    release: () => release?.(),
  };
}
test("concurrent question requests share one reservation and one provider call", async () => {
  const h = questionHarness({ block: true }),
    request = new Request("https://example.test/api/journal/question");
  const pending = h.service.assignJournalQuestion("alice", "2000-01-01", request);
  await new Promise((resolve) => setImmediate(resolve));
  const other = await h.service.assignJournalQuestion("alice", "2000-01-01", request);
  assert.equal(other.pending, true);
  assert.equal(other.question, null);
  assert.equal(h.calls, 1);
  h.release();
  const ready = await pending;
  const again = await h.service.assignJournalQuestion("alice", "2000-01-01", request);
  assert.deepEqual(again.question, ready.question);
  assert.equal(h.calls, 1);
  assert.equal(JSON.stringify(h.inputs).includes("thoughts"), false);
});
test("question generation falls back honestly and provider input contains only the generic intent", async () => {
  const h = questionHarness({ fail: true }),
    request = new Request("https://example.test/api/journal/question");
  const result = await h.service.assignJournalQuestion("alice", "2000-01-01", request);
  assert.equal(result.question?.source, "library");
  assert.equal(h.calls, 1);
  const json = JSON.stringify(h.inputs);
  assert.equal(json.includes("alice"), false);
  assert.equal(json.includes("2000-01-01"), false);
  assert.equal(json.includes("rating"), false);
  assert.equal(json.includes("mood"), false);
  const none = questionHarness({ configured: false });
  assert.equal(
    (await none.service.assignJournalQuestion("bob", "2000-01-01", request)).question?.source,
    "library",
  );
  assert.equal(none.calls, 0);
});
test("365-day exclusions survive backfill; exhaustion leaves writing available", async () => {
  const h = questionHarness({ configured: false });
  for (let i = 0; i < JOURNAL_PROMPTS.length; i++) {
    const p = JOURNAL_PROMPTS[i];
    h.tables.questions.push({
      id: "used-" + i,
      userId: "alice",
      date: "1999-" + i,
      intentId: p.id,
      text: p.question,
      source: "library",
      status: "ready",
      assignedAt: new Date(),
    });
  }
  const request = new Request("https://example.test/api/journal/question");
  const result = await h.service.assignJournalQuestion("alice", "2000-01-01", request);
  assert.equal(result.exhausted, true);
  assert.equal(result.question, null);
  h.tables.questions[0].assignedAt = new Date(Date.now() - 366 * 86_400_000);
  const next = await h.service.assignJournalQuestion("alice", "2000-01-01", request);
  assert.equal(next.question?.intentId, JOURNAL_PROMPTS[0].id);
});
test("generated questions reject repeated wording, unsafe markup, advice, and off-topic output", () => {
  const { service: s } = questionHarness(),
    fallback = "Which small comfort helped you recharge?";
  assert.equal(s.validGeneratedQuestion(fallback, fallback, [fallback]), false);
  assert.equal(s.validGeneratedQuestion("<script>comfort?</script>", fallback, []), false);
  assert.equal(s.validGeneratedQuestion("What is the capital of France?", fallback, []), false);
  assert.equal(
    s.validGeneratedQuestion("Should you seek a diagnosis for your comfort?", fallback, []),
    false,
  );
  assert.equal(
    s.validGeneratedQuestion("Which comfort made a pause feel restorative?", fallback, []),
    true,
  );
});

test("collections isolate entries, encrypt metadata, and keep Personal available", async () => {
  const { service: s, tables } = serviceHarness();
  const collection = await s.createCollection("alice", {
    name: "Private research",
    color: "#123456",
  });
  assert.equal(JSON.stringify(tables.collections).includes("Private research"), false);
  assert.equal(
    (await s.loadCollections("bob")).some((c) => c.id === collection.id),
    false,
  );
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "Personal words",
    date: "2000-01-01",
    version: 0,
  });
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "Work words",
    date: "2000-01-01",
    collectionId: collection.id,
    version: 0,
  });
  assert.equal(
    (await s.loadJournalDay("alice", "2000-01-01", collection.id)).entry?.thoughts,
    "Work words",
  );
  assert.equal((await s.loadJournalDay("alice", "2000-01-01")).entry?.thoughts, "Personal words");
  await assert.rejects(
    () => s.loadJournalDay("bob", "2000-01-01", collection.id),
    (e) => e instanceof RequestError && e.status === 404,
  );
  await assert.rejects(
    () => s.updateCollection("alice", "personal", { archived: true }),
    (e) => e instanceof RequestError && e.status === 400,
  );
  await s.updateCollection("alice", collection.id, { archived: true });
  assert.equal(
    (await s.loadJournalTimeline("alice", {})).entries.some(
      (e) => e.collectionId === collection.id,
    ),
    false,
  );
  assert.equal(
    (await s.loadJournalTimeline("alice", { collectionId: collection.id })).entries.length,
    1,
  );
  await assert.rejects(
    () =>
      s.saveJournalEntry("alice", {
        ...EMPTY_JOURNAL,
        date: "2000-01-01",
        collectionId: collection.id,
        version: 1,
      }),
    (e) => e instanceof RequestError && e.status === 409,
  );
  await s.updateCollection("alice", collection.id, { archived: false, name: "Research" });
  assert.equal(
    (await s.loadCollections("alice")).find((c) => c.id === collection.id)?.name,
    "Research",
  );
});
test("shared checkins have separate optimistic versions and summary counts a day once", async () => {
  const { service: s, tables } = serviceHarness(),
    date = "2000-01-01";
  await s.saveJournalEntry("alice", { ...EMPTY_JOURNAL, thoughts: "one two", date, version: 0 });
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "three",
    date,
    collectionId: "work",
    version: 0,
  });
  const initial = await s.saveJournalCheckin("alice", {
    ...core.EMPTY_CHECKIN,
    date,
    version: 0,
    rating: 0,
    mood: "calm",
    sleep: 7.5,
    factors: ["Work"],
  });
  assert.equal(initial?.version, 1);
  assert.equal(JSON.stringify(tables.checkins).includes("calm"), false);
  for (const collectionId of ["personal", "work"])
    assert.equal((await s.loadJournalDay("alice", date, collectionId)).checkin?.rating, 0);
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "edited",
    mood: "sad",
    rating: 10,
    date,
    collectionId: "work",
    version: 1,
  });
  assert.equal((await s.loadJournalDay("alice", date, "work")).checkin?.rating, 0);
  await assert.rejects(
    () => s.saveJournalCheckin("alice", { ...core.EMPTY_CHECKIN, date, version: 0, rating: 10 }),
    (e) => e instanceof RequestError && e.status === 409,
  );
  const summary = await s.loadJournalSummary("alice", 30, "2000-01-02");
  assert.equal(summary.days.length, 1);
  assert.equal(summary.ratedDays, 1);
  assert.equal(summary.average, 0);
  assert.equal(summary.entryCount, 2);
  assert.equal(summary.activity?.[0].entries, 2);
  assert.equal(summary.wordCount, 3);
  const filtered = await s.loadJournalSummary("alice", 30, "2000-01-02", "work");
  assert.equal(filtered.entryCount, 1);
  assert.equal(filtered.ratedDays, 1);
  assert.equal(filtered.average, 0);
});
test("legacy ciphertext remains readable in Personal and yields a shared untouched checkin", async () => {
  const { service: s, tables } = serviceHarness(),
    date = "2000-01-01",
    id = "old";
  tables.entries.push({
    id,
    date,
    userId: "alice",
    collectionId: "personal",
    version: 1,
    deletedAt: null,
    updatedAt: new Date(),
    ciphertext: crypto.encryptJournal(
      JSON.stringify({ thoughts: "old", answer: "", mood: "calm", rating: 0 }),
      ring,
      "alice",
      "entry",
      s.entryBinding(id, date),
    ),
  });
  assert.equal((await s.loadJournalDay("alice", date)).entry?.thoughts, "old");
  assert.equal((await s.loadJournalDay("alice", date, "work")).checkin?.rating, 0);
  assert.equal((await s.loadJournalSummary("alice", 30, "2000-01-02", "work")).average, 0);
});
test("independent multiple letters seal without entries and encrypt title separately", async () => {
  const { service: s, tables } = serviceHarness();
  const a = await s.sealCapsule("alice", {
    date: "2000-01-01",
    opensOn: "2999-01-01",
    title: "Private title",
    letter: "Private body",
  });
  const b = await s.sealCapsule("alice", {
    date: "2000-01-01",
    opensOn: "2999-01-02",
    title: "Second",
    letter: "Another",
  });
  assert.notEqual(a.id, b.id);
  assert.equal((await s.listCapsules("alice")).length, 2);
  assert.equal((await s.listCapsules("bob")).length, 0);
  assert.equal(JSON.stringify(tables.capsules).includes("Private"), false);
  assert.equal(a.title, "Private title");
  assert.equal(
    JSON.stringify(await s.loadJournalDay("alice", "2000-01-01")).includes("Private body"),
    false,
  );
  await assert.rejects(
    () => s.sealCapsule("alice", { date: "2000-01-01", opensOn: "2999-02-30", letter: "no" }),
    (e) => e instanceof RequestError && e.status === 400,
  );
});
test("timeline decrypts bounded owner rows and supports tags, mood, text, and cursors", async () => {
  const { service: s } = serviceHarness();
  for (const [date, thoughts, tags] of [
    ["2000-01-01", "Walk in the park", ["rest"]],
    ["2000-01-02", "Worked hard", ["work"]],
    ["2000-01-03", "Evening park", ["rest"]],
  ] as const) {
    await s.saveJournalEntry("alice", {
      ...EMPTY_JOURNAL,
      date,
      version: 0,
      thoughts,
      tags: [...tags],
    });
  }
  await s.saveJournalCheckin("alice", {
    ...core.EMPTY_CHECKIN,
    date: "2000-01-01",
    version: 0,
    mood: "calm",
  });
  assert.equal(
    (await s.loadJournalTimeline("alice", { text: "park", tag: "rest", mood: "calm" })).entries
      .length,
    1,
  );
  const first = await s.loadJournalTimeline("alice", { limit: 1 });
  assert.equal(first.entries[0].date, "2000-01-03");
  assert.ok(first.nextCursor);
  const next = await s.loadJournalTimeline("alice", { limit: 1, cursor: first.nextCursor! });
  assert.equal(next.entries[0].date, "2000-01-02");
  assert.equal((await s.loadJournalTimeline("bob", {})).entries.length, 0);
});
test("checkin validation preserves absent values, permits zero, and requires meaningful factors evidence", () => {
  assert.equal(core.checkinHasContent(core.EMPTY_CHECKIN), false);
  assert.equal(core.checkinHasContent({ ...core.EMPTY_CHECKIN, rating: 0 }), true);
  for (const sleep of [-0.5, 24.5, 7.25])
    assert.equal(
      core.journalCheckinSchema.safeParse({ ...core.EMPTY_CHECKIN, sleep }).success,
      false,
    );
  assert.equal(
    core.journalCheckinSchema.safeParse({ ...core.EMPTY_CHECKIN, factors: ["Unknown"] }).success,
    false,
  );
  assert.equal(
    core.journalCheckinSchema.safeParse({ ...core.EMPTY_CHECKIN, factors: ["Work", "Work"] })
      .success,
    false,
  );
  assert.deepEqual(
    core.factorComparisons([{ ...core.EMPTY_CHECKIN, date: "1", rating: 0, factors: ["Work"] }]),
    [],
  );
  const days = Array.from({ length: 6 }, (_, i) => ({
    ...core.EMPTY_CHECKIN,
    date: String(i),
    rating: i < 3 ? 0 : 10,
    factors: i < 3 ? ["Work" as const] : [],
  }));
  const result = core.factorComparisons(days);
  assert.equal(result[0].factor, "Work");
  assert.equal(result[0].taggedAverage, 0);
  assert.equal(result[0].untaggedAverage, 10);
});

test("explicit prompt selection persists as encrypted content and collection capacity is serialized", async () => {
  const { service: s, tables } = serviceHarness(),
    prompt = { intentId: "attention-1", source: "library" as const, text: "What did you notice?" };
  assert.equal(core.journalHasContent({ ...EMPTY_JOURNAL, prompt }), true);
  await s.saveJournalEntry("alice", { ...EMPTY_JOURNAL, prompt, date: "2000-01-01", version: 0 });
  assert.deepEqual((await s.loadJournalDay("alice", "2000-01-01")).question, prompt);
  assert.equal(JSON.stringify(tables.entries).includes(prompt.text), false);
  for (let i = 0; i < 96; i++) tables.collections.push({ id: "custom-" + i, userId: "alice" });
  const created = await Promise.allSettled([
    s.createCollection("alice", { name: "One", color: "#123456" }),
    s.createCollection("alice", { name: "Two", color: "#123456" }),
  ]);
  assert.equal(created.filter((v) => v.status === "fulfilled").length, 1);
  assert.equal(created.filter((v) => v.status === "rejected").length, 1);
});

test("timeline scanning advances across bounded encrypted nonmatches", async () => {
  const { service: s, tables } = serviceHarness();
  for (let i = 0; i < 201; i++) {
    const id = "entry-" + String(i).padStart(3, "0"),
      date = "2000-01-01";
    tables.entries.push({
      id,
      userId: "alice",
      date,
      collectionId: "personal",
      version: 1,
      updatedAt: new Date(),
      deletedAt: null,
      ciphertext: crypto.encryptJournal(
        JSON.stringify({ ...EMPTY_JOURNAL, thoughts: "private" }),
        ring,
        "alice",
        "entry",
        s.entryBinding(id, date, "personal"),
      ),
    });
  }
  const first = await s.loadJournalTimeline("alice", { text: "absent" });
  assert.equal(first.entries.length, 0);
  assert.equal(first.scanned, 200);
  assert.ok(first.nextCursor);
  const next = await s.loadJournalTimeline("alice", { text: "absent", cursor: first.nextCursor! });
  assert.equal(next.scanned, 1);
  assert.equal(next.nextCursor, null);
});

test("On This Day preserves owner collection links without decrypting memory content", async () => {
  const { service: s, tables } = serviceHarness();
  for (const collectionId of ["personal", "work"])
    tables.entries.push({
      id: collectionId,
      userId: "alice",
      collectionId,
      date: "2000-01-01",
      deletedAt: null,
      ciphertext: "unreadable-not-needed",
    });
  tables.entries.push({
    id: "foreign",
    userId: "bob",
    collectionId: "work",
    date: "2000-01-01",
    deletedAt: null,
    ciphertext: "unreadable-not-needed",
  });
  const summary = await s.loadJournalSummary("alice", 30, "2001-01-01");
  assert.deepEqual(summary.memories, ["2000-01-01"]);
  assert.deepEqual(summary.memoryEntries, [
    { date: "2000-01-01", collectionId: "personal" },
    { date: "2000-01-01", collectionId: "work" },
  ]);
});

test("editing and deleting legacy entries preserves independent daily checkins at version zero", async () => {
  const { service: s, tables } = serviceHarness();
  for (const date of ["2000-01-01", "2000-01-02"]) {
    const id = date;
    tables.entries.push({
      id,
      date,
      userId: "alice",
      collectionId: "personal",
      version: 1,
      deletedAt: null,
      updatedAt: new Date(),
      ciphertext: crypto.encryptJournal(
        JSON.stringify({ thoughts: "old", answer: "", mood: "calm", rating: 0 }),
        ring,
        "alice",
        "entry",
        s.entryBinding(id, date),
      ),
    });
  }
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "edited",
    date: "2000-01-01",
    version: 1,
  });
  const day = await s.loadJournalDay("alice", "2000-01-01");
  assert.equal(day.checkin?.rating, 0);
  assert.equal(day.checkin?.version, 0);
  const updated = await s.saveJournalCheckin("alice", {
    ...core.EMPTY_CHECKIN,
    mood: "happy",
    rating: 8,
    date: "2000-01-01",
    version: 0,
  });
  assert.equal(updated?.version, 1);
  await s.deleteJournalEntry("alice", "2000-01-02", 1);
  const deleted = await s.loadJournalDay("alice", "2000-01-02");
  assert.equal(deleted.entry, null);
  assert.equal(deleted.checkin?.rating, 0);
  assert.equal(deleted.checkin?.version, 0);
});

test("clearing a legacy checkin persists the clear across collections and entry edits", async () => {
  const { service: s, tables } = serviceHarness(),
    date = "2000-01-01",
    id = "legacy-clear";
  tables.entries.push({
    id,
    date,
    userId: "alice",
    collectionId: "personal",
    version: 1,
    deletedAt: null,
    updatedAt: new Date(),
    ciphertext: crypto.encryptJournal(
      JSON.stringify({ thoughts: "old", answer: "", mood: "calm", rating: 0 }),
      ring,
      "alice",
      "entry",
      s.entryBinding(id, date),
    ),
  });
  const cleared = await s.saveJournalCheckin("alice", { ...core.EMPTY_CHECKIN, date, version: 0 });
  assert.equal(cleared?.version, 1);
  for (const collectionId of ["personal", "work"]) {
    const day = await s.loadJournalDay("alice", date, collectionId);
    assert.equal(day.checkin?.mood, null);
    assert.equal(day.checkin?.rating, null);
  }
  await s.saveJournalEntry("alice", { ...EMPTY_JOURNAL, thoughts: "updated", date, version: 1 });
  assert.equal((await s.loadJournalSummary("alice", 30, "2000-01-02")).ratedDays, 0);
  const exported = await s.exportJournal("alice");
  assert.equal(exported.checkins[0].rating, null);
});

test("explicit prompt clearing survives reads and export while legacy Personal prompts remain", async () => {
  const { service: s, tables } = serviceHarness(),
    date = "2000-01-01";
  tables.questions.push({
    id: "old-prompt",
    userId: "alice",
    date,
    status: "ready",
    text: "What mattered?",
    source: "library",
    intentId: "legacy",
    assignedAt: new Date(),
  });
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "new writing",
    date,
    version: 0,
  });
  assert.equal((await s.loadJournalDay("alice", date)).question, null);
  assert.equal((await s.loadJournalDay("alice", date, "work")).question, null);
  assert.equal((await s.exportJournal("alice")).entries[0].prompt, null);
  const oldDate = "2000-01-02",
    id = "legacy-prompt";
  tables.questions.push({
    id: "assigned",
    userId: "alice",
    date: oldDate,
    status: "ready",
    text: "What changed?",
    source: "library",
    intentId: "history",
    assignedAt: new Date(),
  });
  tables.entries.push({
    id,
    date: oldDate,
    userId: "alice",
    collectionId: "personal",
    version: 1,
    deletedAt: null,
    updatedAt: new Date(),
    ciphertext: crypto.encryptJournal(
      JSON.stringify({ thoughts: "old writing", answer: "old answer", mood: null, rating: null }),
      ring,
      "alice",
      "entry",
      s.entryBinding(id, oldDate),
    ),
  });
  assert.equal((await s.loadJournalDay("alice", oldDate)).question?.text, "What changed?");
  assert.equal(
    (await s.exportJournal("alice")).entries.find((e) => e.date === oldDate)?.prompt?.text,
    "What changed?",
  );
});

test("export derives legacy shared fields only from Personal and ignores pending prompts", async () => {
  const { service: s, tables } = serviceHarness(),
    date = "2000-01-01";
  await s.saveJournalEntry("alice", {
    ...EMPTY_JOURNAL,
    thoughts: "work",
    mood: "sad",
    rating: 10,
    date,
    collectionId: "work",
    version: 0,
  });
  assert.equal((await s.loadJournalDay("alice", date, "work")).checkin, null);
  const pendingDate = "2000-01-02",
    id = "pending-prompt";
  tables.questions.push({
    id: "pending",
    userId: "alice",
    date: pendingDate,
    status: "pending",
    text: "",
    source: "library",
    intentId: "reserved",
    assignedAt: new Date(),
  });
  tables.entries.push({
    id,
    date: pendingDate,
    userId: "alice",
    collectionId: "personal",
    version: 1,
    deletedAt: null,
    updatedAt: new Date(),
    ciphertext: crypto.encryptJournal(
      JSON.stringify({ thoughts: "old writing", answer: "", mood: null, rating: null }),
      ring,
      "alice",
      "entry",
      s.entryBinding(id, pendingDate),
    ),
  });
  const exported = await s.exportJournal("alice");
  assert.equal(exported.checkins.length, 0);
  assert.equal(exported.entries.find((e) => e.date === pendingDate)?.prompt, null);
  assert.equal(core.journalBackupSchema.safeParse(exported).success, true);
});

test("studio lists keep content private until an owner requests an excerpt", async () => {
  const { service } = serviceHarness();
  const date = "2000-12-15",
    owner = "author";
  const saved = await service.saveJournalEntry(owner, {
    ...EMPTY_JOURNAL,
    date,
    version: 0,
    title: "Page",
    thoughts: "x".repeat(200),
    tags: ["tag-only"],
  });
  await service.saveJournalEntry("other", { ...EMPTY_JOURNAL, date, version: 0, title: "Hidden" });
  await service.saveJournalCheckin(owner, {
    ...core.EMPTY_CHECKIN,
    date,
    version: 0,
    rating: 0,
    mood: "happy",
    gratitude: "private",
  });
  const page = await service.loadJournalList(owner, {
    text: "tag-only",
    mood: "happy",
    tag: "tag-only",
    collectionId: "personal",
  });
  assert.equal(page.entries.length, 1);
  assert.deepEqual(Object.keys(page.entries[0]).sort(), [
    "collectionId",
    "date",
    "id",
    "mood",
    "title",
    "updatedAt",
  ]);
  assert.equal((await service.loadJournalExcerpt(owner, saved!.id)).excerpt, "x".repeat(160));
  await assert.rejects(service.loadJournalExcerpt("other", saved!.id), { status: 404 });
  const overview = await service.loadJournalOverview(owner, date, "personal");
  assert.deepEqual(overview.totals, { personal: 1 });
  assert.deepEqual(overview.selected, page.entries[0]);
  assert.deepEqual(await service.loadJournalActivity(owner, "2000-12-01", date), [
    { date, entries: 1 },
  ]);
  const trends = await service.loadJournalTrends(owner, 90, date);
  assert.equal(trends.average, 0);
  assert.equal(trends.ratedDays, 1);
  assert.equal("gratitude" in trends.days[0], false);
  assert.deepEqual(
    core.journalTrends(date, 30, trends),
    await service.loadJournalTrends(owner, 30, date),
  );
  await service.deleteJournalEntry(owner, date, saved!.version);
  await assert.rejects(service.loadJournalExcerpt(owner, saved!.id), { status: 404 });
});
