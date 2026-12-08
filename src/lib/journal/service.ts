import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Prisma, JournalEntry, JournalCapsule } from "@/generated/prisma/client";
import { database } from "../db";
import { serverEnv } from "../env";
import { RequestError } from "../api";
import { istDateKey, isIsoDate } from "../format";
import { assertJournalDate, capsuleIsDue, journalContentSchema, journalHasContent, summarizeJournal, type JournalDay, type JournalSummary, type JournalContent, type JournalBackup } from "./core";
import { decryptJournal, encryptJournal, parseJournalKeyRing, JournalCryptoError } from "./crypto-core";

export function journalKeys() {
  try { return parseJournalKeyRing(serverEnv().JOURNAL_ENCRYPTION_KEYS); }
  catch { throw new RequestError("Journal encryption is not configured. Contact the workspace administrator.", 503); }
}
function safeDate(date: string) {
  try { return assertJournalDate(date); } catch { throw new RequestError("Choose today or a past date.", 400); }
}
export const entryBinding = (id: string, date: string) => JSON.stringify([id, date]);
export const capsuleBinding = (id: string, date: string, opensOn: string) => JSON.stringify([id, date, opensOn]);
function protect<T>(fn: () => T): T {
  try { return fn(); } catch { throw new RequestError("This journal record could not be decrypted. Your data has not been changed.", 503); }
}
export function readEntry(row: JournalEntry): JournalContent {
  return protect(() => journalContentSchema.parse(JSON.parse(decryptJournal(row.ciphertext, journalKeys(), row.userId, "entry", entryBinding(row.id, row.date)))));
}
function capsuleSummary(row: JournalCapsule) { return { id: row.id, date: row.date, opensOn: row.opensOn, opened: row.openedAt !== null }; }
export async function loadJournalDay(userId: string, date: string): Promise<JournalDay> {
  safeDate(date); journalKeys();
  const [row, question, capsule] = await Promise.all([
    database().journalEntry.findUnique({ where: { userId_date: { userId, date } } }),
    database().journalQuestion.findUnique({ where: { userId_date: { userId, date } } }),
    database().journalCapsule.findFirst({ where: { userId, date, deletedAt: null } }),
  ]);
  return {
    date, entry: row && !row.deletedAt ? { ...readEntry(row), id: row.id, date, version: row.version, updatedAt: row.updatedAt.toISOString() } : null,
    question: question?.status === "ready" ? { text: question.text, source: question.source === "ai" ? "ai" : "library", intentId: question.intentId } : null,
    capsule: capsule ? capsuleSummary(capsule) : null,
    trashed: !!row?.deletedAt,
  };
}
export async function saveJournalEntry(userId: string, input: JournalContent & { date: string; version: number }) {
  safeDate(input.date); const ring = journalKeys();
  const { date, version, ...raw } = input, content = journalContentSchema.parse(raw);
  const row = await database().journalEntry.findUnique({ where: { userId_date: { userId, date } } });
  if (row?.deletedAt) throw new RequestError("This entry is in Trash. Restore or permanently delete it first.", 409);
  if (row ? row.version !== version : version !== 0) throw new RequestError("This entry changed in another tab. Keep your draft and reload the saved version.", 409);
  if (!row && !journalHasContent(content)) return null;
  const id = row?.id ?? randomUUID();
  const ciphertext = encryptJournal(JSON.stringify(content), ring, userId, "entry", entryBinding(id, date));
  if (row) {
    const result = await database().journalEntry.updateMany({ where: { id, userId, version, deletedAt: null }, data: { ciphertext, version: { increment: 1 } } });
    if (result.count !== 1) throw new RequestError("This entry changed in another tab. Your draft has been kept.", 409);
    return { ...content, id, date, version: version + 1, updatedAt: new Date().toISOString() };
  }
  try {
    const created = await database().journalEntry.create({ data: { id, userId, date, ciphertext } });
    return { ...content, id, date, version: created.version, updatedAt: created.updatedAt.toISOString() };
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new RequestError("An entry was created in another tab. Your draft has been kept.", 409);
    throw error;
  }
}
export async function deleteJournalEntry(userId: string, date: string, version: number) {
  safeDate(date);
  const result = await database().journalEntry.updateMany({ where: { userId, date, version, deletedAt: null }, data: { deletedAt: new Date(), version: { increment: 1 } } });
  if (!result.count) {
    const existing = await database().journalEntry.findFirst({ where: { userId, date, deletedAt: null }, select: { id: true } });
    throw new RequestError(existing ? "This entry changed. Reload before deleting." : "Journal entry not found.", existing ? 409 : 404);
  }
  return { deleted: true };
}
export async function sealCapsule(userId: string, input: { date: string; opensOn: string; letter: string }) {
  safeDate(input.date); const today = istDateKey(new Date());
  if (input.opensOn <= today) throw new RequestError("Choose an opening date after today.", 400);
  const ring = journalKeys(), id = randomUUID();
  const ciphertext = encryptJournal(input.letter, ring, userId, "capsule", capsuleBinding(id, input.date, input.opensOn));
  const exists = await database().journalEntry.findFirst({ where: { userId, date: input.date, deletedAt: null }, select: { id: true } });
  if (!exists) throw new RequestError("Save a daily entry before sealing its letter.", 409);
  try {
    const row = await database().journalCapsule.create({ data: { id, userId, date: input.date, opensOn: input.opensOn, ciphertext } });
    return capsuleSummary(row);
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") throw new RequestError("This day already has a letter, possibly in Trash. A sealed letter cannot be replaced.", 409);
    throw error;
  }
}
export async function openCapsule(userId: string, id: string) {
  const row = await database().journalCapsule.findFirst({ where: { id, userId, deletedAt: null } });
  if (!row) throw new RequestError("Letter not found.", 404);
  if (!capsuleIsDue(row.opensOn)) throw new RequestError("This letter is sealed until its opening date.", 403);
  const letter = protect(() => decryptJournal(row.ciphertext, journalKeys(), userId, "capsule", capsuleBinding(id, row.date, row.opensOn)));
  await database().journalCapsule.updateMany({ where: { id, userId, deletedAt: null }, data: { openedAt: row.openedAt ?? new Date() } });
  return { letter };
}
export async function deleteCapsule(userId: string, id: string) {
  const result = await database().journalCapsule.updateMany({ where: { id, userId, deletedAt: null }, data: { deletedAt: new Date() } });
  if (!result.count) throw new RequestError("Letter not found.", 404);
  return { deleted: true };
}
export async function loadJournalSummary(userId: string, range: number, today = istDateKey(new Date())): Promise<JournalSummary> {
  journalKeys();
  const start = new Date(today + "T00:00:00Z"); start.setUTCDate(start.getUTCDate() - range + 1);
  const [rows, memoryRows, capsuleRows] = await Promise.all([
    database().journalEntry.findMany({ where: { userId, deletedAt: null, date: { gte: start.toISOString().slice(0, 10), lte: today } }, orderBy: { date: "asc" } }),
    database().journalEntry.findMany({ where: { userId, deletedAt: null, date: { lt: today.slice(0, 4) + "-01-01", endsWith: today.slice(4) } }, select: { date: true }, orderBy: { date: "desc" }, take: 20 }),
    database().journalCapsule.findMany({ where: { userId, deletedAt: null }, orderBy: { opensOn: "asc" } }),
  ]);
  const days = rows.map(row => { const c = readEntry(row); return { date: row.date, rating: c.rating, mood: c.mood }; });
  return { days, ...summarizeJournal(days), memories: memoryRows.map(r => r.date), capsules: capsuleRows.map(capsuleSummary) };
}

// Portable capsules authenticate all release metadata inside a deployment-key envelope.
// No source owner identifiers or decrypted letters are placed in the backup.
const portableCapsuleSchema = z.object({ date: z.string(), opensOn: z.string(), letter: z.string().max(10_000) }).strict();
export async function exportJournal(userId: string): Promise<JournalBackup> {
  const [entries, questions, capsules] = await Promise.all([
    database().journalEntry.findMany({ where: { userId, deletedAt: null } }),
    database().journalQuestion.findMany({ where: { userId }, orderBy: { assignedAt: "asc" } }),
    database().journalCapsule.findMany({ where: { userId, deletedAt: null } }),
  ]);
  const ring = journalKeys();
  return {
    entries: entries.map(row => ({ date: row.date, ...readEntry(row) })),
    questions: questions.map(q => ({ date: q.date, intentId: q.intentId, text: q.text, source: q.source === "ai" ? "ai" : "library", assignedAt: q.assignedAt.toISOString() })),
    capsules: capsules.map(row => {
      const letter = protect(() => decryptJournal(row.ciphertext, ring, userId, "capsule", capsuleBinding(row.id, row.date, row.opensOn)));
      return { date: row.date, envelope: encryptJournal(JSON.stringify({ date: row.date, opensOn: row.opensOn, letter }), ring, "deployment", "capsule-backup", row.date) };
    }),
  };
}
export function decodePortableCapsule(c: JournalBackup["capsules"][number]) {
  return protect(() => {
    const value = portableCapsuleSchema.parse(JSON.parse(decryptJournal(c.envelope, journalKeys(), "deployment", "capsule-backup", c.date)));
    safeDate(value.date);
    if (value.date !== c.date || !isIsoDate(value.opensOn) || value.opensOn <= value.date) throw new JournalCryptoError();
    return value;
  });
}
export async function journalImportPreview(tx: Prisma.TransactionClient, userId: string, backup: JournalBackup) {
  journalKeys();
  for (const e of backup.entries) safeDate(e.date);
  for (const q of backup.questions) { safeDate(q.date); if (new Date(q.assignedAt).getTime() > Date.now()) throw new RequestError("Question history contains a future assignment.", 400); }
  for (const c of backup.capsules) decodePortableCapsule(c);
  const [entries, capsules, questions] = await Promise.all([
    tx.journalEntry.findMany({ where: { userId }, select: { date: true, version: true, deletedAt: true } }),
    tx.journalCapsule.findMany({ where: { userId }, select: { date: true, deletedAt: true } }),
    tx.journalQuestion.findMany({ where: { userId }, select: { date: true, assignedAt: true } }),
  ]);
  const have = new Set(entries.map(e => e.date)), haveCapsules = new Set(capsules.map(c => c.date));
  return { entries: backup.entries.filter(e => !have.has(e.date)).length, capsules: backup.capsules.filter(c => !haveCapsules.has(c.date)).length,
    conflicts: backup.entries.filter(e => have.has(e.date)).length + backup.capsules.filter(c => haveCapsules.has(c.date)).length,
    fingerprint: JSON.stringify([entries, capsules, questions]) };
}
export async function importJournal(tx: Prisma.TransactionClient, userId: string, backup: JournalBackup) {
  const preview = await journalImportPreview(tx, userId, backup), ring = journalKeys();
  for (const e of backup.entries) {
    const id = randomUUID(), { date, ...content } = e;
    await tx.journalEntry.createMany({ data: [{ id, userId, date, ciphertext: encryptJournal(JSON.stringify(content), ring, userId, "entry", entryBinding(id, date)) }], skipDuplicates: true });
  }
  for (const q of backup.questions) {
    await tx.journalQuestion.createMany({ data: [{ ...q, assignedAt: new Date(q.assignedAt), userId, status: "ready" }], skipDuplicates: true });
  }
  for (const c of backup.capsules) {
    const data = decodePortableCapsule(c), id = randomUUID();
    await tx.journalCapsule.createMany({ data: [{ id, userId, date: c.date, opensOn: data.opensOn, ciphertext: encryptJournal(data.letter, ring, userId, "capsule", capsuleBinding(id, c.date, data.opensOn)) }], skipDuplicates: true });
  }
  return { entries: preview.entries, capsules: preview.capsules, conflicts: preview.conflicts };
}
