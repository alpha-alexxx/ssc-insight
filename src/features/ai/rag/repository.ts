import "server-only";
import { database } from "@/platform/db";
import type { Prisma } from "@/generated/prisma/client";
import type { KnowledgeChunkDraft } from "./chunking";

export type KnowledgeSourceRow = {
  id: string;
  kind: string;
  sourceId: string;
  title: string;
  status: string;
  checksum: string | null;
  errorCode: string | null;
  updatedAt: Date;
  chunkCount: number;
};

export async function listKnowledgeSources(userId: string): Promise<KnowledgeSourceRow[]> {
  const rows = await database().aiKnowledgeSource.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: 60,
    include: { _count: { select: { chunks: true } } },
  });
  const cloudIds = rows.filter((row) => row.kind === "cloud_file").map((row) => row.sourceId);
  const liveFileIds = cloudIds.length
    ? new Set(
        (
          await database().cloudFile.findMany({
            where: { userId, id: { in: cloudIds }, deletedAt: null },
            select: { id: true },
          })
        ).map((file) => file.id),
      )
    : new Set<string>();
  return rows
    .filter((row) => row.kind !== "cloud_file" || liveFileIds.has(row.sourceId))
    .map((row) => ({
      id: row.id,
      kind: row.kind,
      sourceId: row.sourceId,
      title: row.title,
      status: row.status,
      checksum: row.checksum,
      errorCode: row.errorCode,
      updatedAt: row.updatedAt,
      chunkCount: row._count.chunks,
    }));
}

export async function replaceKnowledgeSource(input: {
  userId: string;
  kind: "cloud_file";
  sourceId: string;
  title: string;
  checksum: string;
  chunks: KnowledgeChunkDraft[];
  embeddings: number[][] | null;
}) {
  const db = database();
  const now = new Date();
  return db.$transaction(async (tx) => {
    const source = await tx.aiKnowledgeSource.upsert({
      where: {
        userId_kind_sourceId: {
          userId: input.userId,
          kind: input.kind,
          sourceId: input.sourceId,
        },
      },
      create: {
        userId: input.userId,
        kind: input.kind,
        sourceId: input.sourceId,
        title: input.title.slice(0, 200),
        status: input.chunks.length ? "indexed" : "failed",
        checksum: input.checksum,
        updatedAt: now,
      },
      update: {
        title: input.title.slice(0, 200),
        status: input.chunks.length ? "indexed" : "failed",
        checksum: input.checksum,
        errorCode: input.chunks.length ? null : "EMPTY_DOCUMENT",
        updatedAt: now,
      },
    });
    await tx.aiKnowledgeChunk.deleteMany({ where: { sourceId: source.id, userId: input.userId } });
    if (input.chunks.length) {
      await tx.aiKnowledgeChunk.createMany({
        data: input.chunks.map((chunk) => ({
          sourceId: source.id,
          userId: input.userId,
          ordinal: chunk.ordinal,
          content: chunk.content,
          tokenCount: chunk.tokenCount,
          embedding:
            input.embeddings && input.embeddings[chunk.ordinal]
              ? (input.embeddings[chunk.ordinal] as Prisma.InputJsonValue)
              : undefined,
        })),
      });
    }
    return { id: source.id, status: source.status, chunkCount: input.chunks.length };
  });
}

export async function markKnowledgeSourceFailed(input: {
  userId: string;
  kind: "cloud_file";
  sourceId: string;
  title: string;
  errorCode: string;
}) {
  const db = database();
  const source = await db.aiKnowledgeSource.upsert({
    where: {
      userId_kind_sourceId: {
        userId: input.userId,
        kind: input.kind,
        sourceId: input.sourceId,
      },
    },
    create: {
      userId: input.userId,
      kind: input.kind,
      sourceId: input.sourceId,
      title: input.title.slice(0, 200),
      status: "failed",
      errorCode: input.errorCode.slice(0, 64),
    },
    update: {
      title: input.title.slice(0, 200),
      status: "failed",
      errorCode: input.errorCode.slice(0, 64),
    },
  });
  await db.aiKnowledgeChunk.deleteMany({ where: { sourceId: source.id, userId: input.userId } });
  return source.id;
}

export async function deleteKnowledgeSource(userId: string, id: string) {
  const result = await database().aiKnowledgeSource.deleteMany({ where: { id, userId } });
  return result.count > 0;
}

export async function deleteKnowledgeSourceByFile(userId: string, fileId: string) {
  await database().aiKnowledgeSource.deleteMany({
    where: { userId, kind: "cloud_file", sourceId: fileId },
  });
}

export async function loadIndexedChunks(userId: string, limit = 800) {
  const rows = await database().aiKnowledgeChunk.findMany({
    where: { userId, source: { status: "indexed" } },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      content: true,
      embedding: true,
      sourceId: true,
      source: { select: { title: true, kind: true, sourceId: true } },
    },
  });
  const cloudIds = [
    ...new Set(
      rows.filter((row) => row.source.kind === "cloud_file").map((row) => row.source.sourceId),
    ),
  ];
  const liveFileIds = cloudIds.length
    ? new Set(
        (
          await database().cloudFile.findMany({
            where: { userId, id: { in: cloudIds }, deletedAt: null },
            select: { id: true },
          })
        ).map((file) => file.id),
      )
    : new Set<string>();
  return rows
    .filter((row) => row.source.kind !== "cloud_file" || liveFileIds.has(row.source.sourceId))
    .map((row) => ({
      id: row.id,
      content: row.content,
      embedding: row.embedding,
      sourceId: row.sourceId,
      source: { title: row.source.title, kind: row.source.kind },
    }));
}
