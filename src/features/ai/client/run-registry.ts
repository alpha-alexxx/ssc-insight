"use client";

import { AI_RUN_LOCAL_LIMIT, type AiRunFeature, type AiRunStatus } from "@/features/ai/runs";

export const AI_RUN_REGISTRY_KEY = "ssc.ai.runs.v1";

export type LocalRunDescriptor = {
  id: string;
  feature: AiRunFeature;
  status: AiRunStatus;
  prompt?: string;
  window?: string;
  date?: string;
  endDate?: string;
  conversationKey?: string;
  assistantMessageKey?: string;
  createdAt: string;
  updatedAt: string;
};

function isFeature(value: unknown): value is AiRunFeature {
  return value === "chat" || value === "analyse" || value === "todos" || value === "extract";
}

function isStatus(value: unknown): value is AiRunStatus {
  return (
    value === "queued" ||
    value === "running" ||
    value === "completed" ||
    value === "failed" ||
    value === "cancelled" ||
    value === "expired"
  );
}

function parseDescriptor(value: unknown): LocalRunDescriptor | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.id !== "string" || !record.id) return null;
  if (!isFeature(record.feature) || !isStatus(record.status)) return null;
  const now = new Date().toISOString();
  return {
    id: record.id,
    feature: record.feature,
    status: record.status,
    ...(typeof record.prompt === "string" ? { prompt: record.prompt.slice(0, 4_000) } : {}),
    ...(typeof record.window === "string" ? { window: record.window.slice(0, 40) } : {}),
    ...(typeof record.date === "string" ? { date: record.date.slice(0, 10) } : {}),
    ...(typeof record.endDate === "string" ? { endDate: record.endDate.slice(0, 10) } : {}),
    ...(typeof record.conversationKey === "string"
      ? { conversationKey: record.conversationKey.slice(0, 80) }
      : {}),
    ...(typeof record.assistantMessageKey === "string"
      ? { assistantMessageKey: record.assistantMessageKey.slice(0, 80) }
      : {}),
    createdAt: typeof record.createdAt === "string" ? record.createdAt : now,
    updatedAt: typeof record.updatedAt === "string" ? record.updatedAt : now,
  };
}

const EMPTY_RUNS: LocalRunDescriptor[] = [];
let cachedRuns: LocalRunDescriptor[] | null = null;
const runListeners = new Set<() => void>();

function notifyRuns() {
  runListeners.forEach((listener) => listener());
}

/** Subscribe to local-registry changes so history can show live background runs. */
export function subscribeLocalRuns(listener: () => void): () => void {
  runListeners.add(listener);
  return () => {
    runListeners.delete(listener);
  };
}

/** Stable snapshot for useSyncExternalStore. Reads localStorage once, then follows saves. */
export function getLocalRunsSnapshot(): LocalRunDescriptor[] {
  if (typeof window === "undefined") return EMPTY_RUNS;
  if (cachedRuns === null) cachedRuns = loadLocalRuns();
  return cachedRuns;
}

export function loadLocalRuns(): LocalRunDescriptor[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AI_RUN_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map(parseDescriptor)
      .filter((item): item is LocalRunDescriptor => item !== null)
      .slice(0, AI_RUN_LOCAL_LIMIT);
  } catch {
    return [];
  }
}

export function saveLocalRuns(runs: LocalRunDescriptor[]): void {
  const now = Date.now();
  const active = runs
    .filter((run) => {
      if (run.status === "queued" || run.status === "running") return true;
      const created = Date.parse(run.createdAt);
      return Number.isFinite(created) ? now - created < 24 * 60 * 60 * 1000 : false;
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, AI_RUN_LOCAL_LIMIT);
  cachedRuns = active;
  notifyRuns();
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AI_RUN_REGISTRY_KEY, JSON.stringify(active));
  } catch {
    // Private mode/full quota: in-memory behaviour still works.
  }
}

export function rememberLocalRun(
  descriptor: Omit<LocalRunDescriptor, "createdAt" | "updatedAt"> & {
    createdAt?: string;
    updatedAt?: string;
  },
): void {
  const existing = loadLocalRuns().find((run) => run.id === descriptor.id);
  const now = new Date().toISOString();
  const next: LocalRunDescriptor = {
    ...descriptor,
    createdAt: descriptor.createdAt ?? existing?.createdAt ?? now,
    updatedAt: descriptor.updatedAt ?? now,
  };
  saveLocalRuns([next, ...loadLocalRuns().filter((run) => run.id !== descriptor.id)]);
}

export function updateLocalRun(
  id: string,
  patch: Partial<Pick<LocalRunDescriptor, "status">>,
): void {
  const existing = loadLocalRuns();
  const found = existing.find((run) => run.id === id);
  if (!found) return;
  saveLocalRuns([
    { ...found, ...patch, updatedAt: new Date().toISOString() },
    ...existing.filter((run) => run.id !== id),
  ]);
}

export function forgetLocalRun(id: string): void {
  saveLocalRuns(loadLocalRuns().filter((run) => run.id !== id));
}
