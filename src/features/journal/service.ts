import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type {
  JournalEntry as EntryRow,
  JournalCapsule,
  JournalCollection as CollectionRow,
  JournalCheckin as CheckinRow,
} from "@/generated/prisma/client";
import { database } from "@/platform/db";
import { serverEnv } from "@/platform/env";
import { RequestError } from "@/platform/http/server-http";
import { istDateKey, isIsoDate } from "@/platform/format";
import {
  assertJournalDate,
  capsuleIsDue,
  capsuleWriteSchema,
  journalContentSchema,
  journalCheckinSchema,
  collectionContentSchema,
  collectionIdSchema,
  DEFAULT_COLLECTIONS,
  EMPTY_CHECKIN,
  journalHasContent,
  checkinHasContent,
  summarizeJournal,
  factorComparisons,
  timelineFilterSchema,
  journalTrends,
  type JournalList,
  type JournalOverview,
  type JournalListItem,
  type JournalDay,
  type JournalSummary,
  type JournalContent,
  type JournalCheckinContent,
  type JournalCheckin,
  type JournalTimeline,
} from "@/features/journal/core";
import { week, shiftDay, shiftMonth } from "@/features/journal/dates";
import {
  decryptJournal,
  encryptJournal,
  parseJournalKeyRing,
} from "@/features/journal/crypto-core";

export function journalKeys() {
  try {
    return parseJournalKeyRing(serverEnv().JOURNAL_ENCRYPTION_KEYS);
  } catch {
    throw new RequestError(
      "Journal encryption is not configured. Contact the workspace administrator.",
      503,
    );
  }
}
export function safeDate(date: string) {
  try {
    return assertJournalDate(date);
  } catch {
    throw new RequestError("Choose today or a past date.", 400);
  }
}
// Legacy entry bindings are retained; v2 entries additionally bind their collection.
export const entryBinding = (id: string, date: string, collectionId?: string) =>
  JSON.stringify(collectionId ? [id, date, collectionId] : [id, date]);
export const capsuleBinding = (id: string, date: string, opensOn: string) =>
  JSON.stringify([id, date, opensOn]);
export const collectionBinding = (id: string) => JSON.stringify([id]);
export const checkinBinding = (id: string, date: string) => JSON.stringify([id, date]);
export function protect<T>(fn: () => T): T {
  try {
    return fn();
  } catch {
    throw new RequestError(
      "This journal record could not be decrypted. Your data has not been changed.",
      503,
    );
  }
}
export function readEntry(row: EntryRow): JournalContent {
  return protect(() => {
    const ring = journalKeys();
    let text: string;
    try {
      text = decryptJournal(
        row.ciphertext,
        ring,
        row.userId,
        "entry",
        entryBinding(row.id, row.date, row.collectionId),
      );
    } catch (error) {
      if (row.collectionId !== "personal") throw error;
      text = decryptJournal(
        row.ciphertext,
        ring,
        row.userId,
        "entry",
        entryBinding(row.id, row.date),
      );
    }
    return journalContentSchema.parse(JSON.parse(text));
  });
}
export function readCheckin(row: CheckinRow): JournalCheckinContent {
  return protect(() =>
    journalCheckinSchema.parse(
      JSON.parse(
        decryptJournal(
          row.ciphertext,
          journalKeys(),
          row.userId,
          "checkin",
          checkinBinding(row.id, row.date),
        ),
      ),
    ),
  );
}
export function readCollection(row: CollectionRow) {
  const content = protect(() =>
    collectionContentSchema.parse(
      JSON.parse(
        decryptJournal(
          row.ciphertext,
          journalKeys(),
          row.userId,
          "collection",
          collectionBinding(row.id),
        ),
      ),
    ),
  );
  return {
    ...content,
    id: row.id,
    archived: !!row.archivedAt,
    builtIn: DEFAULT_COLLECTIONS.some((c) => c.id === row.id),
  };
}
export async function loadCollections(userId: string) {
  journalKeys();
  const rows = await database().journalCollection.findMany({
      where: { userId },
      orderBy: { createdAt: "asc" },
    }),
    have = new Set(rows.map((r) => r.id));
  return [...DEFAULT_COLLECTIONS.filter((c) => !have.has(c.id)), ...rows.map(readCollection)];
}
async function requireCollection(userId: string, id: string, writing = false) {
  collectionIdSchema.parse(id);
  const collection = (await loadCollections(userId)).find((c) => c.id === id);
  if (!collection) throw new RequestError("Collection not found.", 404);
  if (writing && collection.archived)
    throw new RequestError("Unarchive this collection before editing its entries.", 409);
  return collection;
}
export async function createCollection(
  userId: string,
  raw: z.infer<typeof collectionContentSchema>,
) {
  const content = collectionContentSchema.parse(raw),
    id = randomUUID(),
    ring = journalKeys();
  const row = await database().$transaction(async (tx) => {
    // Serialize collection capacity decisions across tabs and server instances.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"journal-collections:" + userId}, 0))`;
    const rows = await tx.journalCollection.findMany({ where: { userId }, select: { id: true } }),
      ids = new Set([...DEFAULT_COLLECTIONS.map((c) => c.id), ...rows.map((c) => c.id)]);
    if (ids.size >= 100)
      throw new RequestError(
        "You can keep up to 100 journal collections, including archived collections.",
        409,
      );
    return tx.journalCollection.create({
      data: {
        id,
        userId,
        ciphertext: encryptJournal(
          JSON.stringify(content),
          ring,
          userId,
          "collection",
          collectionBinding(id),
        ),
      },
    });
  });
  return readCollection(row);
}
export async function updateCollection(
  userId: string,
  id: string,
  input: { name?: string; color?: string; archived?: boolean },
) {
  const current = await requireCollection(userId, id);
  if (id === "personal" && input.archived)
    throw new RequestError("Personal cannot be archived.", 400);
  const content = collectionContentSchema.parse({
    name: input.name ?? current.name,
    color: input.color ?? current.color,
  });
  const data = {
    ciphertext: encryptJournal(
      JSON.stringify(content),
      journalKeys(),
      userId,
      "collection",
      collectionBinding(id),
    ),
    archivedAt: (input.archived ?? current.archived) ? new Date() : null,
  };
  const row = await database().journalCollection.upsert({
    where: { userId_id: { userId, id } },
    create: { id, userId, ...data },
    update: data,
  });
  return readCollection(row);
}
function entryView(row: EntryRow) {
  return {
    ...readEntry(row),
    id: row.id,
    date: row.date,
    collectionId: row.collectionId,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}
function checkinView(row: CheckinRow): JournalCheckin {
  return {
    ...readCheckin(row),
    id: row.id,
    date: row.date,
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}
export function capsuleSummary(
  row: Pick<JournalCapsule, "id" | "userId" | "date" | "opensOn" | "titleCiphertext" | "openedAt">,
) {
  const title = row.titleCiphertext
    ? protect(() =>
        decryptJournal(
          row.titleCiphertext!,
          journalKeys(),
          row.userId,
          "capsule-title",
          capsuleBinding(row.id, row.date, row.opensOn),
        ),
      )
    : "";
  return { id: row.id, date: row.date, opensOn: row.opensOn, opened: row.openedAt !== null, title };
}
async function loadCheckin(userId: string, date: string): Promise<JournalCheckin | null> {
  const row = await database().journalCheckin.findUnique({
    where: { userId_date: { userId, date } },
  });
  if (row) return checkinView(row);
  const legacy = await database().journalEntry.findUnique({
    where: { userId_collectionId_date: { userId, collectionId: "personal", date } },
  });
  if (!legacy || legacy.deletedAt) return null;
  const content = readEntry(legacy);
  if (content.mood === null && content.rating === null) return null;
  return {
    ...EMPTY_CHECKIN,
    mood: content.mood,
    rating: content.rating,
    id: "legacy",
    date,
    version: 0,
    updatedAt: legacy.updatedAt.toISOString(),
  };
}
export async function loadJournalDay(
  userId: string,
  date: string,
  collectionId = "personal",
  projection: "full" | "writer" = "full",
): Promise<JournalDay> {
  safeDate(date);
  if (projection === "full") await requireCollection(userId, collectionId);
  else await ensureNotebook(userId, collectionId);
  const [row, question, capsules, checkin] = await Promise.all([
    database().journalEntry.findUnique({
      where: { userId_collectionId_date: { userId, collectionId, date } },
    }),
    database().journalQuestion.findUnique({ where: { userId_date: { userId, date } } }),
    projection === "writer"
      ? []
      : database().journalCapsule.findMany({
          where: { userId, date, deletedAt: null },
          orderBy: { createdAt: "desc" },
        }),
    loadCheckin(userId, date),
  ]);
  const summaries = capsules.map(capsuleSummary),
    entry = row && !row.deletedAt ? entryView(row) : null;
  return {
    date,
    collectionId,
    entry,
    checkin,
    question:
      entry?.prompt !== undefined
        ? entry.prompt
        : collectionId === "personal" && question?.status === "ready"
          ? {
              text: question.text,
              source: question.source === "ai" ? "ai" : "library",
              intentId: question.intentId,
            }
          : null,
    capsule: summaries[0] ?? null,
    capsules: summaries,
    trashed: !!row?.deletedAt,
  };
}
// Promote legacy daily fields without advancing the check-in version seen by an open tab.
// A real check-in (including an explicitly cleared one) always wins via skipDuplicates.
function legacyCheckinData(row: EntryRow) {
  if (row.collectionId !== "personal") return null;
  const content = readEntry(row);
  if (content.mood === null && content.rating === null) return null;
  const id = randomUUID();
  return {
    id,
    userId: row.userId,
    date: row.date,
    version: 0,
    ciphertext: encryptJournal(
      JSON.stringify({ ...EMPTY_CHECKIN, mood: content.mood, rating: content.rating }),
      journalKeys(),
      row.userId,
      "checkin",
      checkinBinding(id, row.date),
    ),
  };
}
const conflict = () =>
  new RequestError(
    "This record changed in another tab. Keep your draft and reload the saved version.",
    409,
  );
function duplicate(error: unknown) {
  return !!error && typeof error === "object" && "code" in error && error.code === "P2002";
}
export async function saveJournalEntry(
  userId: string,
  input: JournalContent & { date: string; version: number; collectionId?: string },
) {
  safeDate(input.date);
  const collectionId = input.collectionId ?? "personal";
  await requireCollection(userId, collectionId, true);
  const { date, version, collectionId: _collection, ...raw } = input;
  void _collection;
  const content = journalContentSchema.parse(raw),
    ring = journalKeys();
  const row = await database().journalEntry.findUnique({
    where: { userId_collectionId_date: { userId, collectionId, date } },
  });
  if (row?.deletedAt)
    throw new RequestError("This entry is in Trash. Restore or permanently delete it first.", 409);
  if (row ? row.version !== version : version !== 0) throw conflict();
  if (!row && !journalHasContent(content)) return null;
  const id = row?.id ?? randomUUID(),
    ciphertext = encryptJournal(
      JSON.stringify(content),
      ring,
      userId,
      "entry",
      entryBinding(id, date, collectionId),
    );
  if (row) {
    const legacy = legacyCheckinData(row);
    await database().$transaction(async (tx) => {
      const result = await tx.journalEntry.updateMany({
        where: { id, userId, collectionId, version, deletedAt: null },
        data: { ciphertext, version: { increment: 1 } },
      });
      if (result.count !== 1) throw conflict();
      if (legacy) await tx.journalCheckin.createMany({ data: [legacy], skipDuplicates: true });
    });
    return {
      ...content,
      id,
      date,
      collectionId,
      version: version + 1,
      updatedAt: new Date().toISOString(),
    };
  }
  try {
    return entryView(
      await database().journalEntry.create({
        data: { id, userId, collectionId, date, ciphertext },
      }),
    );
  } catch (error) {
    if (duplicate(error)) throw conflict();
    throw error;
  }
}
export async function saveJournalCheckin(
  userId: string,
  input: JournalCheckinContent & { date: string; version: number },
) {
  safeDate(input.date);
  const { date, version, ...raw } = input,
    content = journalCheckinSchema.parse(raw),
    ring = journalKeys();
  const row = await database().journalCheckin.findUnique({
    where: { userId_date: { userId, date } },
  });
  if (row ? row.version !== version : version !== 0) throw conflict();
  // A cleared legacy fallback needs its own row so subsequent reads cannot revive it.
  if (!row && !checkinHasContent(content) && !(await loadCheckin(userId, date))) return null;
  const id = row?.id ?? randomUUID(),
    ciphertext = encryptJournal(
      JSON.stringify(content),
      ring,
      userId,
      "checkin",
      checkinBinding(id, date),
    );
  if (row) {
    const result = await database().journalCheckin.updateMany({
      where: { id, userId, version },
      data: { ciphertext, version: { increment: 1 } },
    });
    if (result.count !== 1) throw conflict();
    return { ...content, id, date, version: version + 1, updatedAt: new Date().toISOString() };
  }
  try {
    return checkinView(
      await database().journalCheckin.create({ data: { id, userId, date, ciphertext } }),
    );
  } catch (error) {
    if (duplicate(error)) throw conflict();
    throw error;
  }
}
export async function deleteJournalEntry(
  userId: string,
  date: string,
  version: number,
  collectionId = "personal",
) {
  safeDate(date);
  await requireCollection(userId, collectionId);
  const row = await database().journalEntry.findUnique({
    where: { userId_collectionId_date: { userId, collectionId, date } },
  });
  if (!row || row.deletedAt) throw new RequestError("Journal entry not found.", 404);
  if (row.version !== version) throw conflict();
  const legacy = legacyCheckinData(row);
  await database().$transaction(async (tx) => {
    const result = await tx.journalEntry.updateMany({
      where: { id: row.id, userId, collectionId, version, deletedAt: null },
      data: { deletedAt: new Date(), version: { increment: 1 } },
    });
    if (result.count !== 1) throw conflict();
    if (legacy) await tx.journalCheckin.createMany({ data: [legacy], skipDuplicates: true });
  });
  return { deleted: true };
}
export async function sealCapsule(
  userId: string,
  input: { date: string; opensOn: string; title?: string; letter: string },
) {
  const parsed = capsuleWriteSchema.safeParse(input);
  if (!parsed.success) throw new RequestError("Choose valid letter content and dates.", 400);
  input = parsed.data;
  safeDate(input.date);
  if (!isIsoDate(input.opensOn) || input.opensOn <= istDateKey(new Date()))
    throw new RequestError("Choose an opening date after today.", 400);
  const ring = journalKeys(),
    id = randomUUID(),
    binding = capsuleBinding(id, input.date, input.opensOn);
  const row = await database().journalCapsule.create({
    data: {
      id,
      userId,
      date: input.date,
      opensOn: input.opensOn,
      portableId: randomUUID(),
      ciphertext: encryptJournal(input.letter, ring, userId, "capsule", binding),
      titleCiphertext: encryptJournal(input.title ?? "", ring, userId, "capsule-title", binding),
    },
  });
  return capsuleSummary(row);
}
export async function listCapsules(userId: string) {
  journalKeys();
  const rows = await database().journalCapsule.findMany({
    where: { userId, deletedAt: null },
    select: {
      id: true,
      userId: true,
      date: true,
      opensOn: true,
      titleCiphertext: true,
      openedAt: true,
    },
    orderBy: [{ opensOn: "asc" }, { id: "asc" }],
  });
  return rows.map(capsuleSummary);
}
export async function openCapsule(userId: string, id: string) {
  const row = await database().journalCapsule.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw new RequestError("Letter not found.", 404);
  if (!capsuleIsDue(row.opensOn))
    throw new RequestError("This letter is sealed until its opening date.", 403);
  const letter = protect(() =>
    decryptJournal(
      row.ciphertext,
      journalKeys(),
      userId,
      "capsule",
      capsuleBinding(id, row.date, row.opensOn),
    ),
  );
  await database().journalCapsule.updateMany({
    where: { id, userId, deletedAt: null },
    data: { openedAt: row.openedAt ?? new Date() },
  });
  return { letter };
}
export async function deleteCapsule(userId: string, id: string) {
  const result = await database().journalCapsule.updateMany({
    where: { id, userId, deletedAt: null },
    data: { deletedAt: new Date() },
  });
  if (!result.count) throw new RequestError("Letter not found.", 404);
  return { deleted: true };
}
export async function loadJournalSummary(
  userId: string,
  range: number,
  today = istDateKey(new Date()),
  collectionId?: string,
  extras = true,
): Promise<JournalSummary> {
  journalKeys();
  if (collectionId) await requireCollection(userId, collectionId);
  const start = new Date(today + "T00:00:00Z");
  start.setUTCDate(start.getUTCDate() - range + 1);
  const date = { gte: start.toISOString().slice(0, 10), lte: today };
  const [rows, checkins, memoryRows, capsuleRows, legacyRows] = await Promise.all([
    database().journalEntry.findMany({
      where: { userId, deletedAt: null, date, ...(collectionId ? { collectionId } : {}) },
      orderBy: { date: "asc" },
    }),
    database().journalCheckin.findMany({ where: { userId, date }, orderBy: { date: "asc" } }),
    !extras
      ? []
      : database().journalEntry.findMany({
          where: {
            userId,
            deletedAt: null,
            date: { lt: today.slice(0, 4) + "-01-01", endsWith: today.slice(4) },
          },
          select: { date: true, collectionId: true },
          orderBy: [{ date: "desc" }, { collectionId: "asc" }],
          take: 100,
        }),
    !extras
      ? []
      : database().journalCapsule.findMany({
          where: { userId, deletedAt: null },
          orderBy: { opensOn: "asc" },
        }),
    collectionId && collectionId !== "personal"
      ? database().journalEntry.findMany({
          where: { userId, collectionId: "personal", deletedAt: null, date },
        })
      : Promise.resolve([]),
  ]);
  const contents = rows.map((row) => ({ row, content: readEntry(row) }));
  const byDate = new Map<string, JournalCheckinContent>();
  for (const { row, content } of [
    ...contents,
    ...legacyRows.map((row) => ({ row, content: readEntry(row) })),
  ])
    if (row.collectionId === "personal" && (content.mood !== null || content.rating !== null))
      byDate.set(row.date, { ...EMPTY_CHECKIN, mood: content.mood, rating: content.rating });
  for (const row of checkins) byDate.set(row.date, readCheckin(row));
  const activityMap = new Map<string, { date: string; entries: number; words: number }>();
  for (const { row, content } of contents) {
    const a = activityMap.get(row.date) ?? { date: row.date, entries: 0, words: 0 };
    a.entries++;
    a.words += [content.thoughts, content.answer]
      .join(" ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    activityMap.set(row.date, a);
  }
  const days = [...byDate]
    .map(([date, content]) => ({ date, ...content }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    days,
    activity: [...activityMap.values()],
    ...summarizeJournal(days),
    entryCount: rows.length,
    wordCount: [...activityMap.values()].reduce((total, day) => total + day.words, 0),
    factorComparisons: factorComparisons(days),
    memories: [...new Set(memoryRows.map((r) => r.date))].slice(0, 20),
    memoryEntries: memoryRows.map((r) => ({ date: r.date, collectionId: r.collectionId })),
    capsules: capsuleRows.map(capsuleSummary),
  };
}
export async function loadJournalTimeline(
  userId: string,
  raw: z.input<typeof timelineFilterSchema>,
): Promise<JournalTimeline> {
  journalKeys();
  const input = timelineFilterSchema.parse(raw);
  if (input.collectionId) await ensureNotebook(userId, input.collectionId);
  const activeCollections = input.collectionId
    ? []
    : (await loadCollections(userId)).filter((item) => !item.archived).map((item) => item.id);
  let cursor: { date: string; id: string } | null = null;
  if (input.cursor)
    try {
      cursor = z
        .object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), id: z.string().max(100) })
        .parse(JSON.parse(Buffer.from(input.cursor, "base64url").toString("utf8")));
    } catch {
      throw new RequestError("Invalid timeline cursor.", 400);
    }
  // Scan at most 200 encrypted records per request; cursor advances through nonmatches too.
  const rows = await database().journalEntry.findMany({
    where: {
      userId,
      deletedAt: null,
      ...(input.collectionId
        ? { collectionId: input.collectionId }
        : { collectionId: { in: activeCollections } }),
      ...(cursor
        ? { OR: [{ date: { lt: cursor.date } }, { date: cursor.date, id: { lt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ date: "desc" }, { id: "desc" }],
    take: input.text || input.tag || input.mood ? 201 : input.limit + 1,
  });
  const scannedRows = rows.slice(0, input.text || input.tag || input.mood ? 200 : input.limit),
    dates = [...new Set(scannedRows.map((r) => r.date))];
  const checkins = dates.length
    ? await database().journalCheckin.findMany({ where: { userId, date: { in: dates } } })
    : [];
  const byDate = new Map<string, JournalCheckinContent>();
  for (const row of checkins) byDate.set(row.date, readCheckin(row));
  const personal = new Map(
    scannedRows.filter((row) => row.collectionId === "personal").map((row) => [row.date, row]),
  );
  const missing = dates.filter((date) => !byDate.has(date) && !personal.has(date));
  if (missing.length) {
    const legacy = await database().journalEntry.findMany({
      where: { userId, collectionId: "personal", deletedAt: null, date: { in: missing } },
    });
    for (const row of legacy) personal.set(row.date, row);
  }
  const decoded = new Map<string, ReturnType<typeof entryView>>();
  function decode(row: EntryRow) {
    const entry = decoded.get(row.id) ?? entryView(row);
    decoded.set(row.id, entry);
    return entry;
  }
  const entries: JournalTimeline["entries"] = [];
  let scanned = 0,
    last: EntryRow | undefined;
  for (const row of scannedRows) {
    scanned++;
    last = row;
    const fallback = personal.get(row.date);
    if (!byDate.has(row.date) && fallback) {
      const { mood, rating } = decode(fallback);
      if (mood !== null || rating !== null)
        byDate.set(row.date, { ...EMPTY_CHECKIN, mood, rating });
    }
    const checkin = byDate.get(row.date) ?? null;
    if (input.mood && checkin?.mood !== input.mood) continue;
    const entry = decode(row);
    if (input.tag && !entry.tags?.some((t) => t.toLowerCase() === input.tag!.toLowerCase()))
      continue;
    if (
      input.text &&
      ![entry.title ?? "", entry.thoughts, entry.answer, ...(entry.tags ?? [])]
        .join(" ")
        .toLowerCase()
        .includes(input.text.toLowerCase())
    )
      continue;
    entries.push({ ...entry, checkin });
    if (entries.length === input.limit) break;
  }
  const more = scanned < rows.length;
  return {
    entries,
    scanned,
    truncated: more,
    nextCursor:
      more && last
        ? Buffer.from(JSON.stringify({ date: last.date, id: last.id })).toString("base64url")
        : null,
  };
}
async function ensureNotebook(userId: string, id: string) {
  collectionIdSchema.parse(id);
  if (DEFAULT_COLLECTIONS.some((book) => book.id === id)) return;
  const book = await database().journalCollection.findUnique({
    where: { userId_id: { userId, id } },
    select: { id: true },
  });
  if (!book) throw new RequestError("Collection not found.", 404);
}
function listItem(entry: JournalTimeline["entries"][number]): JournalListItem {
  const { id, date, updatedAt, title, collectionId, checkin } = entry;
  return {
    id,
    date,
    updatedAt,
    title: title ?? "",
    collectionId: collectionId ?? "personal",
    mood: checkin?.mood ?? null,
  };
}
export async function loadJournalList(
  userId: string,
  filters: z.input<typeof timelineFilterSchema> = {},
): Promise<JournalList> {
  const page = await loadJournalTimeline(userId, filters);
  return { ...page, entries: page.entries.map(listItem) };
}
export async function loadJournalExcerpt(userId: string, id: string) {
  const row = await database().journalEntry.findFirst({ where: { userId, id, deletedAt: null } });
  if (!row) throw new RequestError("Entry not found.", 404);
  const { thoughts, answer } = readEntry(row);
  return {
    excerpt: Array.from(thoughts.trim() || answer.trim())
      .slice(0, 160)
      .join(""),
  };
}
export async function loadJournalOverview(
  userId: string,
  date: string,
  collectionId: string,
): Promise<JournalOverview> {
  safeDate(date);
  const [counts, page, checkin] = await Promise.all([
    database().journalEntry.groupBy({
      by: ["collectionId"],
      where: { userId, deletedAt: null },
      _count: { _all: true },
    }),
    loadJournalList(userId, { collectionId, limit: 3 }),
    loadCheckin(userId, date),
  ]);
  let selected = page.entries.find((item) => item.date === date) ?? null;
  if (!selected && page.entries.length === 3 && date < page.entries[2].date) {
    const row = await database().journalEntry.findFirst({
      where: { userId, collectionId, date, deletedAt: null },
    });
    if (row) selected = listItem({ ...entryView(row), checkin });
  }
  return {
    totals: Object.fromEntries(counts.map((row) => [row.collectionId, row._count._all])),
    selected,
    recent: page.entries,
    checkin,
  };
}
export async function loadJournalActivity(userId: string, month: string, date: string) {
  safeDate(date);
  safeDate(month);
  journalKeys();
  const first = shiftMonth(month, 0),
    last = shiftDay(shiftMonth(first, 1), -1);
  const rows = await database().journalEntry.groupBy({
    by: ["date"],
    where: {
      userId,
      deletedAt: null,
      OR: [{ date: { gte: first, lte: last } }, { date: { in: week(date) } }],
    },
    _count: { _all: true },
  });
  return rows.map((row) => ({ date: row.date, entries: row._count._all }));
}
export async function loadJournalTrends(
  userId: string,
  range: number,
  today = istDateKey(new Date()),
) {
  const summary = await loadJournalSummary(userId, range, today, undefined, false);
  return journalTrends(today, range, {
    activity: summary.activity ?? [],
    days: summary.days.map(({ date, rating, mood, factors }) => ({
      date,
      rating,
      mood,
      factors: factors ?? [],
    })),
  });
}
export {
  exportJournal,
  decodePortableCapsule,
  journalImportPreview,
  importJournal,
} from "@/features/journal/backup";
