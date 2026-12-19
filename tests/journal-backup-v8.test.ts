import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import vm from "node:vm";
import ts from "typescript";
import { z } from "zod";
import * as core from "../src/features/journal/core";
import * as crypto from "../src/features/journal/crypto-core";
import * as format from "../src/platform/format";
import {
  journalBackupSchema,
  legacyJournalBackupSchema,
  migrateLegacyJournal,
} from "../src/features/journal/backup-core";
import { resetJournalAccount } from "../src/features/journal/reset";

test("v8 accepts API bounds and separates collection/date, shared check-in and letter identities", () => {
  const data = {
    collections: [
      { id: "personal", name: "x".repeat(60), color: "#A65236", archived: false },
      { id: "work", name: "Work", color: "#536C8A", archived: false },
    ],
    entries: ["personal", "work"].map((collectionId) => ({
      collectionId,
      date: "2000-01-01",
      title: "x".repeat(120),
      thoughts: "",
      answer: "",
      tags: [],
      prompt: { text: "?", source: "library", intentId: "intent" },
    })),
    checkins: [
      { date: "2000-01-01", ...core.EMPTY_CHECKIN, rating: 0, factors: [...core.FACTORS] },
    ],
    capsules: ["a", "b"].map((portableId) => ({
      portableId,
      date: "2000-01-01",
      envelope: "x".repeat(20),
    })),
  };
  assert.equal(journalBackupSchema.safeParse(data).success, true);
  assert.equal(
    journalBackupSchema.safeParse({ ...data, entries: [data.entries[0], data.entries[0]] }).success,
    false,
  );
  assert.equal(
    journalBackupSchema.safeParse({ ...data, checkins: [data.checkins[0], data.checkins[0]] })
      .success,
    false,
  );
  assert.equal(
    journalBackupSchema.safeParse({ ...data, capsules: [data.capsules[0], data.capsules[0]] })
      .success,
    false,
  );
  assert.equal(
    journalBackupSchema.safeParse({
      ...data,
      entries: [{ ...data.entries[0], collectionId: "missing" }],
    }).success,
    false,
  );
});

test("v7 adapter retains daily rating zero and prompt snapshots without orphan history", () => {
  const legacy = legacyJournalBackupSchema.parse({
    entries: [
      { date: "2000-01-01", thoughts: "old words", answer: "old answer", mood: "calm", rating: 0 },
    ],
    questions: [
      {
        date: "2000-01-01",
        text: "What mattered?",
        source: "library",
        intentId: "value",
        assignedAt: "2000-01-01T00:00:00.000Z",
      },
      {
        date: "2000-01-02",
        text: "What next?",
        source: "ai",
        intentId: "next",
        assignedAt: "2000-01-02T00:00:00.000Z",
      },
    ],
    capsules: [],
  });
  const migrated = migrateLegacyJournal(legacy);
  assert.equal(journalBackupSchema.safeParse(migrated).success, true);
  assert.equal(migrated.entries[0].collectionId, "personal");
  assert.equal(migrated.entries[0].prompt?.text, "What mattered?");
  assert.equal(migrated.checkins[0].rating, 0);
  assert.equal("questions" in migrated, false);
});

type Row = Record<string, unknown>;
function harness() {
  const ring = { active: "test", keys: { test: "42".repeat(32) } };
  const tables = {
    journalEntry: [] as Row[],
    journalCheckin: [] as Row[],
    journalCapsule: [] as Row[],
    journalCollection: [] as Row[],
    journalQuestion: [] as Row[],
  };
  const identities = {
    journalEntry: ["userId", "collectionId", "date"],
    journalCheckin: ["userId", "date"],
    journalCapsule: ["userId", "portableId"],
    journalCollection: ["userId", "id"],
    journalQuestion: ["userId", "date"],
  };
  const db = Object.fromEntries(
    Object.entries(tables).map(([name, rows]) => [
      name,
      {
        findMany: async ({ where }: { where: Row }) =>
          rows.filter(
            (row) =>
              row.userId === where.userId &&
              (where.deletedAt === undefined || row.deletedAt === where.deletedAt),
          ),
        createMany: async ({ data }: { data: Row[] }) => {
          let count = 0;
          for (const row of data)
            if (
              !rows.some((old) =>
                identities[name as keyof typeof tables].every((key) => old[key] === row[key]),
              )
            ) {
              rows.push({ deletedAt: null, version: 1, ...row });
              count++;
            }
          return { count };
        },
      },
    ]),
  );
  Object.assign(db, { $executeRaw: async () => 0 });
  const entryBinding = (id: string, date: string, collectionId?: string) =>
    JSON.stringify(collectionId ? [id, date, collectionId] : [id, date]);
  const capsuleBinding = (id: string, date: string, opensOn: string) =>
    JSON.stringify([id, date, opensOn]);
  const collectionBinding = (id: string) => JSON.stringify([id]);
  const checkinBinding = (id: string, date: string) => JSON.stringify([id, date]);
  const service = {
    journalKeys: () => ring,
    protect: <T>(fn: () => T) => fn(),
    safeDate: core.assertJournalDate,
    entryBinding,
    capsuleBinding,
    collectionBinding,
    checkinBinding,
    readEntry: (row: Row) =>
      core.journalContentSchema.parse(
        JSON.parse(
          crypto.decryptJournal(
            row.ciphertext as string,
            ring,
            row.userId as string,
            "entry",
            entryBinding(row.id as string, row.date as string, row.collectionId as string),
          ),
        ),
      ),
    readCheckin: (row: Row) =>
      core.journalCheckinSchema.parse(
        JSON.parse(
          crypto.decryptJournal(
            row.ciphertext as string,
            ring,
            row.userId as string,
            "checkin",
            checkinBinding(row.id as string, row.date as string),
          ),
        ),
      ),
    readCollection: (row: Row) => ({
      ...JSON.parse(
        crypto.decryptJournal(
          row.ciphertext as string,
          ring,
          row.userId as string,
          "collection",
          collectionBinding(row.id as string),
        ),
      ),
      id: row.id,
      archived: !!row.archivedAt,
    }),
  };
  const dependencies: Record<string, unknown> = {
    "server-only": {},
    "node:crypto": createRequire(import.meta.url)("node:crypto"),
    zod: { z },
    "@/platform/db": { database: () => db },
    "@/platform/http/server-http": {
      RequestError: class extends Error {
        constructor(
          message: string,
          public status: number,
        ) {
          super(message);
        }
      },
    },
    "@/platform/format": format,
    "@/features/journal/core": core,
    "@/features/journal/crypto-core": crypto,
    "@/features/journal/service": service,
    "./core": core,
    "./crypto-core": crypto,
    "./service": service,
  };
  const output = ts.transpileModule(readFileSync("src/features/journal/backup.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const compiled = { exports: {} };
  vm.runInThisContext("(function(require,module,exports){" + output + "\n})")(
    (name: string) => {
      assert.ok(name in dependencies, name);
      return dependencies[name];
    },
    compiled,
    compiled.exports,
  );
  return {
    db,
    tables,
    service,
    ring,
    backup: compiled.exports as typeof import("../src/features/journal/backup"),
  };
}

test("v8 opaque letters retain independent identities, rebind owner and import idempotently", async () => {
  const h = harness(),
    date = "2000-01-01",
    opensOn = "2999-01-01";
  for (const id of ["a", "b"])
    h.tables.journalCapsule.push({
      id,
      userId: "alice",
      date,
      opensOn,
      portableId: null,
      openedAt: null,
      deletedAt: null,
      titleCiphertext: crypto.encryptJournal(
        "Private title",
        h.ring,
        "alice",
        "capsule-title",
        h.service.capsuleBinding(id, date, opensOn),
      ),
      ciphertext: crypto.encryptJournal(
        "Private body",
        h.ring,
        "alice",
        "capsule",
        h.service.capsuleBinding(id, date, opensOn),
      ),
    });
  const exported = await h.backup.exportJournal("alice");
  assert.equal(journalBackupSchema.safeParse(exported).success, true);
  assert.equal(JSON.stringify(exported).includes("Private"), false);
  assert.equal(JSON.stringify(exported).includes(opensOn), false);
  assert.equal(JSON.stringify(exported).includes("alice"), false);
  assert.throws(() =>
    h.backup.decodePortableCapsule({ ...exported.capsules[0], portableId: "other" }),
  );
  const first = await h.backup.importJournal(h.db as never, "bob", exported);
  assert.equal(first.capsules, 2);
  const again = await h.backup.importJournal(h.db as never, "bob", exported);
  assert.equal(again.capsules, 0);
  assert.equal(again.conflicts, 2);
  const bob = h.tables.journalCapsule.find((row) => row.userId === "bob")!;
  assert.equal(
    crypto.decryptJournal(
      bob.titleCiphertext as string,
      h.ring,
      "bob",
      "capsule-title",
      h.service.capsuleBinding(bob.id as string, date, opensOn),
    ),
    "Private title",
  );
  assert.throws(() =>
    crypto.decryptJournal(
      bob.ciphertext as string,
      h.ring,
      "alice",
      "capsule",
      h.service.capsuleBinding(bob.id as string, date, opensOn),
    ),
  );
});

test("journal reset dry-run never mutates, execute names only exact-owner journal tables", async () => {
  const calls: { table: string; userId: string; method: string }[] = [];
  const tx = Object.fromEntries(
    [
      "journalEntry",
      "journalCheckin",
      "journalCapsule",
      "journalQuestion",
      "journalCollection",
    ].map((table) => [
      table,
      {
        count: async ({ where }: { where: { userId: string } }) => {
          calls.push({ table, userId: where.userId, method: "count" });
          return 3;
        },
        deleteMany: async ({ where }: { where: { userId: string } }) => {
          calls.push({ table, userId: where.userId, method: "delete" });
          return { count: 3 };
        },
      },
    ]),
  );
  const dry = await resetJournalAccount(tx as never, "verified-owner");
  assert.equal(dry.executed, false);
  assert.equal(
    calls.some((c) => c.method === "delete"),
    false,
  );
  await resetJournalAccount(tx as never, "verified-owner", true);
  assert.equal(calls.filter((c) => c.method === "delete").length, 5);
  assert.equal(
    calls.every((c) => c.userId === "verified-owner"),
    true,
  );
  const route = readFileSync("src/app/api/journal/reset/route.ts", "utf8");
  assert.match(route, /resetJournalAccount\(tx, user\.id, execute\)/);
  assert.match(route, /\.strict\(\)/);
});

test("journal merge preserves existing and trashed records across dates and collections", async () => {
  const h = harness();
  const backup = {
    collections: [
      { id: "personal", name: "Personal", color: "#A65236", archived: false },
      { id: "work", name: "Work", color: "#536C8A", archived: false },
    ],
    entries: ["personal", "work"].map((collectionId) => ({
      collectionId,
      date: "2000-01-01",
      title: "original",
      thoughts: "words",
      answer: "",
      tags: [],
      prompt: null,
    })),
    checkins: [{ date: "2000-01-01", ...core.EMPTY_CHECKIN, rating: 0 }],
    capsules: [],
  };
  const first = await h.backup.importJournal(h.db as never, "alice", backup);
  assert.equal(first.entries, 2);
  assert.equal(first.checkins, 1);
  h.tables.journalEntry[0].deletedAt = new Date();
  const snapshot = JSON.stringify(h.tables);
  const second = await h.backup.importJournal(h.db as never, "alice", {
    ...backup,
    entries: backup.entries.map((e) => ({ ...e, title: "replacement" })),
    checkins: [{ ...backup.checkins[0], rating: 10 }],
  });
  assert.equal(second.entries, 0);
  assert.equal(second.checkins, 0);
  assert.equal(second.conflicts, 3);
  assert.equal(JSON.stringify(h.tables), snapshot);
  const other = await h.backup.importJournal(h.db as never, "bob", backup);
  assert.equal(other.entries, 2);
  assert.equal(other.checkins, 1);
  assert.equal(h.tables.journalEntry.filter((e) => e.userId === "alice").length, 2);
});

test("shared Trash represents journal rows with generic labels and excludes decryption", () => {
  const source = readFileSync("src/features/recovery/trash-service.ts", "utf8");
  assert.equal(
    source.includes('const label = kind === "journal" ? "Journal entry" : "Sealed letter"'),
    true,
  );
  assert.equal(source.includes("decryptJournal"), false);
  assert.equal(source.includes("titleCiphertext"), false);
  assert.equal(source.includes("readEntry"), false);
});

test("import does not shadow existing legacy daily metadata with a new shared check-in", async () => {
  const h = harness(),
    date = "2000-01-01",
    id = "legacy";
  h.tables.journalEntry.push({
    id,
    userId: "alice",
    collectionId: "personal",
    date,
    deletedAt: null,
    ciphertext: crypto.encryptJournal(
      JSON.stringify({ ...core.EMPTY_JOURNAL, mood: "calm", rating: 0 }),
      h.ring,
      "alice",
      "entry",
      h.service.entryBinding(id, date, "personal"),
    ),
  });
  const backup = {
    collections: [],
    entries: [],
    checkins: [{ date, ...core.EMPTY_CHECKIN, rating: 10 }],
    capsules: [],
  };
  const result = await h.backup.importJournal(h.db as never, "alice", backup);
  assert.equal(result.checkins, 0);
  assert.equal(result.conflicts, 1);
  assert.equal(h.tables.journalCheckin.length, 0);
});

test("legacy capsule imports match randomized prior exports and old existing date identities", async () => {
  const h = harness(),
    date = "2000-01-01",
    opensOn = "2999-01-01";
  const makeBackup = () =>
    migrateLegacyJournal(
      legacyJournalBackupSchema.parse({
        entries: [],
        questions: [],
        capsules: [
          {
            date,
            envelope: crypto.encryptJournal(
              JSON.stringify({ date, opensOn, letter: "old private letter" }),
              h.ring,
              "deployment",
              "capsule-backup",
              date,
            ),
          },
        ],
      }),
    );
  const first = makeBackup(),
    second = makeBackup();
  assert.notEqual(first.capsules[0].envelope, second.capsules[0].envelope);
  assert.equal((await h.backup.importJournal(h.db as never, "alice", first)).capsules, 1);
  assert.equal((await h.backup.importJournal(h.db as never, "alice", second)).capsules, 0);
  const exported = await h.backup.exportJournal("alice");
  assert.equal(
    h.backup.decodePortableCapsule(exported.capsules[0]).title,
    "Letter to my future self",
  );
  assert.equal((await h.backup.importJournal(h.db as never, "alice", exported)).capsules, 0);
  h.tables.journalCapsule.push({
    id: "old-existing",
    userId: "bob",
    date,
    portableId: null,
    deletedAt: null,
  });
  assert.equal((await h.backup.importJournal(h.db as never, "bob", first)).capsules, 0);
});

test("authenticated opened future envelopes and over-capacity collection imports are refused", async () => {
  const h = harness(),
    date = "2000-01-01",
    opensOn = "2999-01-01",
    portableId = "future";
  const envelope = crypto.encryptJournal(
    JSON.stringify({ date, opensOn, portableId, title: "", letter: "future", opened: true }),
    h.ring,
    "deployment",
    "capsule-backup-v2",
    JSON.stringify([portableId, date]),
  );
  assert.throws(() => h.backup.decodePortableCapsule({ date, portableId, envelope }));
  const collections = Array.from({ length: 98 }, (_, i) => ({
    id: "custom-" + i,
    name: "Collection",
    color: "#A65236",
    archived: false,
  }));
  await assert.rejects(
    () =>
      h.backup.importJournal(h.db as never, "alice", {
        collections,
        entries: [],
        checkins: [],
        capsules: [],
      }),
    /100 journal collections/,
  );
  assert.equal(h.tables.journalCollection.length, 0);
});

test("unchanged journal preview fingerprints survive database row ordering", async () => {
  const h = harness();
  const backup = {
    collections: [{ id: "personal", name: "Personal", color: "#A65236", archived: false }],
    entries: ["2000-01-01", "2000-01-02"].map((date) => ({
      collectionId: "personal",
      date,
      title: "",
      thoughts: "writing",
      answer: "",
      tags: [],
      prompt: null,
    })),
    checkins: [],
    capsules: [],
  };
  await h.backup.importJournal(h.db as never, "alice", backup);
  const first = await h.backup.journalImportPreview(h.db as never, "alice", backup);
  h.tables.journalEntry.reverse();
  const reordered = await h.backup.journalImportPreview(h.db as never, "alice", backup);
  assert.equal(reordered.fingerprint, first.fingerprint);
  h.tables.journalEntry[0].version = 2;
  assert.notEqual(
    (await h.backup.journalImportPreview(h.db as never, "alice", backup)).fingerprint,
    first.fingerprint,
  );
});
