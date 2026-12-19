import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { database } from "@/platform/db";
import { RequestError } from "@/platform/http/server-http";
import { isIsoDate, istDateKey } from "@/platform/format";
import { DEFAULT_COLLECTIONS, EMPTY_CHECKIN } from "@/features/journal/core";
import { type JournalBackup } from "@/features/journal/backup-core";
import { decryptJournal, encryptJournal, JournalCryptoError } from "@/features/journal/crypto-core";
import {
  journalKeys,
  protect,
  safeDate,
  readEntry,
  readCheckin,
  readCollection,
  entryBinding,
  capsuleBinding,
  checkinBinding,
  collectionBinding,
} from "@/features/journal/service";

const portableCapsuleSchema = z
  .object({
    date: z.string(),
    opensOn: z.string(),
    letter: z.string().max(10_000),
    title: z.string().max(80).default(""),
    portableId: z.string().optional(),
    opened: z.boolean().default(false),
  })
  .strict();
const formatToday = () => istDateKey(new Date());
const portableBinding = (id: string, date: string) => JSON.stringify([id, date]);
/** Includes readable entry/check-in content only on the explicit journal export path. */
export async function exportJournal(userId: string): Promise<JournalBackup> {
  const [entries, questions, capsules, collections, checkins] = await Promise.all([
    database().journalEntry.findMany({ where: { userId, deletedAt: null } }),
    database().journalQuestion.findMany({ where: { userId }, orderBy: { assignedAt: "asc" } }),
    database().journalCapsule.findMany({ where: { userId, deletedAt: null } }),
    database().journalCollection.findMany({ where: { userId } }),
    database().journalCheckin.findMany({ where: { userId } }),
  ]);
  const ring = journalKeys(),
    questionsByDate = new Map(questions.map((q) => [q.date, q]));
  const shared = new Map(checkins.map((c) => [c.date, { date: c.date, ...readCheckin(c) }]));
  const haveCollections = new Set(collections.map((c) => c.id));
  const exportedEntries = entries.map((row) => {
    const content = readEntry(row),
      q = row.collectionId === "personal" ? questionsByDate.get(row.date) : undefined;
    if (
      row.collectionId === "personal" &&
      !shared.has(row.date) &&
      (content.mood !== null || content.rating !== null)
    )
      shared.set(row.date, {
        date: row.date,
        ...EMPTY_CHECKIN,
        mood: content.mood,
        rating: content.rating,
      });
    return {
      date: row.date,
      collectionId: row.collectionId,
      title: content.title ?? "",
      thoughts: content.thoughts,
      answer: content.answer,
      tags: content.tags ?? [],
      prompt:
        content.prompt !== undefined
          ? content.prompt
          : q?.status === "ready"
            ? {
                text: q.text,
                source: q.source === "ai" ? ("ai" as const) : ("library" as const),
                intentId: q.intentId,
              }
            : null,
    };
  });
  return {
    collections: [
      ...DEFAULT_COLLECTIONS.filter((c) => !haveCollections.has(c.id)).map(
        ({ id, name, color, archived }) => ({ id, name, color, archived }),
      ),
      ...collections.map((c) => {
        const { id, name, color, archived } = readCollection(c);
        return { id, name, color, archived };
      }),
    ],
    entries: exportedEntries,
    checkins: [...shared.values()],
    capsules: capsules.map((row) => {
      const portableId = row.portableId ?? "letter:" + row.id;
      const binding = capsuleBinding(row.id, row.date, row.opensOn);
      const letter = protect(() =>
        decryptJournal(row.ciphertext, ring, userId, "capsule", binding),
      );
      const title = row.titleCiphertext
        ? protect(() =>
            decryptJournal(row.titleCiphertext!, ring, userId, "capsule-title", binding),
          )
        : "Letter to my future self";
      return {
        portableId,
        date: row.date,
        envelope: encryptJournal(
          JSON.stringify({
            date: row.date,
            opensOn: row.opensOn,
            portableId,
            title,
            letter,
            opened: row.openedAt != null,
          }),
          ring,
          "deployment",
          "capsule-backup-v2",
          portableBinding(portableId, row.date),
        ),
      };
    }),
  };
}
export function decodePortableCapsule(c: JournalBackup["capsules"][number]) {
  return protect(() => {
    const legacy = c.portableId.startsWith("legacy:");
    const value = portableCapsuleSchema.parse(
      JSON.parse(
        decryptJournal(
          c.envelope,
          journalKeys(),
          "deployment",
          legacy ? "capsule-backup" : "capsule-backup-v2",
          legacy ? c.date : portableBinding(c.portableId, c.date),
        ),
      ),
    );
    safeDate(value.date);
    if (
      value.date !== c.date ||
      !isIsoDate(value.opensOn) ||
      value.opensOn <= value.date ||
      (value.opened && value.opensOn > formatToday()) ||
      (!legacy && value.portableId !== c.portableId)
    )
      throw new JournalCryptoError();
    return {
      ...value,
      title: legacy ? value.title || "Letter to my future self" : value.title,
      portableId: legacy ? "legacy-day:" + c.date : c.portableId,
    };
  });
}
export async function journalImportPreview(
  tx: Prisma.TransactionClient,
  userId: string,
  backup: JournalBackup,
) {
  journalKeys();
  for (const e of backup.entries) safeDate(e.date);
  for (const c of backup.checkins) safeDate(c.date);
  const decoded = backup.capsules.map(decodePortableCapsule);
  const [entries, capsules, checkins, collections] = await Promise.all([
    tx.journalEntry.findMany({ where: { userId } }),
    tx.journalCapsule.findMany({
      where: { userId },
      select: { id: true, portableId: true, date: true, deletedAt: true },
    }),
    tx.journalCheckin.findMany({ where: { userId }, select: { date: true, version: true } }),
    tx.journalCollection.findMany({
      where: { userId },
      select: { id: true, updatedAt: true, archivedAt: true },
    }),
  ]);
  const key = (e: { collectionId: string; date: string }) =>
    JSON.stringify([e.collectionId, e.date]);
  const have = new Set(entries.map(key)),
    haveCapsules = new Set(capsules.map((c) => c.portableId ?? "letter:" + c.id)),
    haveCheckins = new Set(checkins.map((c) => c.date)),
    haveCollections = new Set(collections.map((c) => c.id));
  const collectionCount = new Set([
    ...DEFAULT_COLLECTIONS.map((c) => c.id),
    ...collections.map((c) => c.id),
    ...backup.collections.map((c) => c.id),
  ]).size;
  if (collectionCount > 100)
    throw new RequestError("This import would exceed the limit of 100 journal collections.", 400);
  // Legacy v7 supported exactly one letter per day. Match both old DB rows and
  // independently randomized v7 exports by that stable historical identity.
  for (const capsule of capsules)
    if (!capsule.portableId) haveCapsules.add("legacy-day:" + capsule.date);
  const incomingCheckinDates = new Set(backup.checkins.map((c) => c.date));
  for (const row of entries) {
    if (
      row.collectionId !== "personal" ||
      row.deletedAt ||
      haveCheckins.has(row.date) ||
      !incomingCheckinDates.has(row.date)
    )
      continue;
    const content = readEntry(row);
    if (content.mood !== null || content.rating !== null) haveCheckins.add(row.date);
  }
  return {
    existingCapsuleIds: [...haveCapsules],
    existingCheckinDates: [...haveCheckins],
    entries: backup.entries.filter((e) => !have.has(key(e))).length,
    capsules: decoded.filter((c) => !haveCapsules.has(c.portableId)).length,
    checkins: backup.checkins.filter((c) => !haveCheckins.has(c.date)).length,
    collections: backup.collections.filter((c) => !haveCollections.has(c.id)).length,
    conflicts:
      backup.entries.filter((e) => have.has(key(e))).length +
      decoded.filter((c) => haveCapsules.has(c.portableId)).length +
      backup.checkins.filter((c) => haveCheckins.has(c.date)).length,
    fingerprint: JSON.stringify([
      entries.sort((a, b) => a.id.localeCompare(b.id)),
      capsules.sort((a, b) => a.id.localeCompare(b.id)),
      checkins.sort((a, b) => a.date.localeCompare(b.date)),
      collections.sort((a, b) => a.id.localeCompare(b.id)),
    ]),
  };
}
async function insertChunks<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  for (let offset = 0; offset < rows.length; offset += 500)
    await write(rows.slice(offset, offset + 500));
}
/** Merge-only for every journal record, including when the tracker import replaces mocks. */
export async function importJournal(
  tx: Prisma.TransactionClient,
  userId: string,
  backup: JournalBackup,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"journal-collections:" + userId}, 0))`;
  const preview = await journalImportPreview(tx, userId, backup),
    ring = journalKeys();
  const collections = backup.collections.map(({ id, name, color, archived }) => ({
    id,
    userId,
    archivedAt: archived && id !== "personal" ? new Date() : null,
    ciphertext: encryptJournal(
      JSON.stringify({ name, color }),
      ring,
      userId,
      "collection",
      collectionBinding(id),
    ),
  }));
  await insertChunks(collections, (data) =>
    tx.journalCollection.createMany({ data, skipDuplicates: true }),
  );
  const entries = backup.entries.map(({ date, collectionId, ...content }) => {
    const id = randomUUID();
    return {
      id,
      userId,
      date,
      collectionId,
      ciphertext: encryptJournal(
        JSON.stringify({ ...content, mood: null, rating: null }),
        ring,
        userId,
        "entry",
        entryBinding(id, date, collectionId),
      ),
    };
  });
  await insertChunks(entries, (data) => tx.journalEntry.createMany({ data, skipDuplicates: true }));
  const checkins = backup.checkins
    .filter((c) => !preview.existingCheckinDates.includes(c.date))
    .map(({ date, ...content }) => {
      const id = randomUUID();
      return {
        id,
        userId,
        date,
        ciphertext: encryptJournal(
          JSON.stringify(content),
          ring,
          userId,
          "checkin",
          checkinBinding(id, date),
        ),
      };
    });
  await insertChunks(checkins, (data) =>
    tx.journalCheckin.createMany({ data, skipDuplicates: true }),
  );
  const capsules = backup.capsules
    .map((c) => decodePortableCapsule(c))
    .filter((c) => !preview.existingCapsuleIds.includes(c.portableId))
    .map((content) => {
      const id = randomUUID(),
        binding = capsuleBinding(id, content.date, content.opensOn);
      return {
        id,
        userId,
        portableId: content.portableId,
        date: content.date,
        opensOn: content.opensOn,
        openedAt: content.opened ? new Date() : null,
        titleCiphertext: encryptJournal(content.title, ring, userId, "capsule-title", binding),
        ciphertext: encryptJournal(content.letter, ring, userId, "capsule", binding),
      };
    });
  await insertChunks(capsules, (data) =>
    tx.journalCapsule.createMany({ data, skipDuplicates: true }),
  );
  return {
    entries: preview.entries,
    capsules: preview.capsules,
    checkins: preview.checkins,
    collections: preview.collections,
    conflicts: preview.conflicts,
  };
}
