import "server-only";
import { randomInt } from "node:crypto";
import { database } from "../db";
import { RequestError } from "../api";
import { resolveAiConfig } from "../ai/resolve";
import { createAiProvider } from "../ai/provider";
import { aiLimits } from "../ai/server";
import { reserveAiUsage, settleSafely } from "../ai/usage";
import { consumeRateLimit, requestIdentity } from "../rate-limit";
import { JOURNAL_PROMPTS } from "./prompts";
import { assertJournalDate, normalizeQuestion, questionTooSimilar } from "./core";
import { journalKeys } from "./service";

export function validGeneratedQuestion(text: string, fallback: string, history: string[]) {
  const trimmed = text.trim(),
    words = normalizeQuestion(trimmed).split(" ");
  const anchors = normalizeQuestion(fallback)
    .split(" ")
    .filter((w) => w.length > 4);
  return (
    trimmed.length >= 12 &&
    trimmed.length <= 180 &&
    trimmed.endsWith("?") &&
    trimmed.split("?").length === 2 &&
    words.length <= 30 &&
    !/[<>\n\r]/.test(trimmed) &&
    !/diagnos|disorder|suicid|trauma|medicat|therapy|password|api key/i.test(trimmed) &&
    anchors.some((w) => words.includes(w)) &&
    !questionTooSimilar(trimmed, history)
  );
}
export async function assignJournalQuestion(userId: string, date: string, request: Request) {
  try {
    assertJournalDate(date);
  } catch {
    throw new RequestError("Choose today or a past date.", 400);
  }
  journalKeys();
  const db = database();
  // Serialize prompt reservations per owner, including different backfilled dates.
  const reserved = await db.$transaction(
    async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
      const existing = await tx.journalQuestion.findUnique({
        where: { userId_date: { userId, date } },
      });
      if (existing) {
        if (existing.status === "pending" && Date.now() - existing.assignedAt.getTime() > 60_000) {
          const row = await tx.journalQuestion.update({
            where: { id: existing.id },
            data: { status: "ready" },
          });
          return { row, owned: false, history: [] as string[] };
        }
        return { row: existing, owned: false, history: [] as string[] };
      }
      const history = await tx.journalQuestion.findMany({
        where: { userId, assignedAt: { gte: new Date(Date.now() - 365 * 86_400_000) } },
      });
      const used = new Set(history.map((q) => q.intentId));
      const texts = history.map((q) => q.text);
      const eligible = JOURNAL_PROMPTS.filter(
        (p) => !used.has(p.id) && !questionTooSimilar(p.question, texts),
      );
      if (!eligible.length) return null;
      const prompt = eligible[randomInt(eligible.length)];
      const row = await tx.journalQuestion.create({
        data: { userId, date, intentId: prompt.id, text: prompt.question },
      });
      return { row, owned: true, history: texts };
    },
    { maxWait: 10_000, timeout: 15_000 },
  );
  if (!reserved) return { question: null, pending: false, exhausted: true };
  if (!reserved.owned)
    return {
      question:
        reserved.row.status === "ready"
          ? {
              text: reserved.row.text,
              source: reserved.row.source,
              intentId: reserved.row.intentId,
            }
          : null,
      pending: reserved.row.status !== "ready",
      exhausted: false,
    };
  let text = reserved.row.text,
    source = "library";
  let reservation: Awaited<ReturnType<typeof reserveAiUsage>> | undefined;
  try {
    const resolved = await resolveAiConfig(userId);
    if (resolved) {
      const limit = await consumeRateLimit(
        "ai",
        requestIdentity(userId, request),
        resolved.source === "user",
      );
      if (limit.outcome !== "denied") {
        const config = resolved.config;
        reservation = await reserveAiUsage(userId, {
          feature: "journal",
          model: config.model,
          provider: config.provider,
          protocol: config.protocol,
          reservedTokens: 800,
          limits: aiLimits(config),
        });
        // This intentionally has no dependency on entry, mood, capsule, exam or coach context.
        const result = await createAiProvider(config).complete({
          messages: [
            {
              role: "system",
              content:
                "Write exactly one gentle English journal question, at most 25 words. Preserve the supplied reflection intent and its key topic. Do not ask for identifying details, diagnose, or offer advice. Return only the question.",
            },
            { role: "user", content: reserved.row.text },
          ],
          maxOutputTokens: 120,
          signal: AbortSignal.timeout(12_000),
        });
        await settleSafely({
          id: reservation.id,
          userId,
          status: "success",
          ...result.usage,
          tokensCharged: result.usage.totalTokens,
          providerCalls: result.providerCalls,
        });
        reservation = undefined;
        if (validGeneratedQuestion(result.text, text, reserved.history)) {
          text = result.text.trim();
          source = "ai";
        }
      }
    }
  } catch {
    if (reservation)
      await settleSafely({
        id: reservation.id,
        userId,
        status: "error",
        inputTokens: 0,
        outputTokens: 0,
        tokensCharged: reservation.reservedTokens,
        providerCalls: 1,
        errorCode: "JOURNAL_QUESTION_UNAVAILABLE",
      });
  }
  // A crashed generator's library fallback may already have been finalized by another request.
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${userId}, 0))`;
    const recent = await tx.journalQuestion.findMany({
      where: { userId, assignedAt: { gte: new Date(Date.now() - 365 * 86_400_000) } },
    });
    if (
      source === "ai" &&
      questionTooSimilar(
        text,
        recent.filter((q) => q.id !== reserved.row.id).map((q) => q.text),
      )
    ) {
      text = reserved.row.text;
      source = "library";
    }
    await tx.journalQuestion.updateMany({
      where: { id: reserved.row.id, userId, status: "pending" },
      data: { text, source, status: "ready" },
    });
  });
  const final = await db.journalQuestion.findUniqueOrThrow({ where: { id: reserved.row.id } });
  return {
    question: { text: final.text, source: final.source, intentId: final.intentId },
    pending: false,
    exhausted: false,
  };
}
