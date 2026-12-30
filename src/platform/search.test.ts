import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Pagination contract for the unified search service. The in-memory store
 * below implements just enough of the Prisma `where` shape the searchers send
 * (equality, prefix, contains, AND/OR/NOT and the keyset timestamp/id pair),
 * so walking the returned cursors proves no row is skipped or repeated.
 */

const fake = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  const store: { attempts: Row[]; tasks: Row[] } = { attempts: [], tasks: [] };

  function valueMatches(value: unknown, condition: unknown): boolean {
    if (condition instanceof Date) {
      return value instanceof Date && value.getTime() === condition.getTime();
    }
    if (condition === null || condition === undefined) return value === condition;
    if (typeof condition !== "object") return value === condition;
    const c = condition as Record<string, unknown>;
    const text = String(value ?? "").toLowerCase();
    if ("equals" in c) return text === String(c.equals ?? "").toLowerCase();
    if ("startsWith" in c) return text.startsWith(String(c.startsWith ?? "").toLowerCase());
    if ("contains" in c) return text.includes(String(c.contains ?? "").toLowerCase());
    if ("lt" in c) {
      if (c.lt instanceof Date) {
        return value instanceof Date && value.getTime() < c.lt.getTime();
      }
      return typeof value === "string" && typeof c.lt === "string" && value < c.lt;
    }
    throw new Error(`Unsupported predicate: ${JSON.stringify(c)}`);
  }

  function matches(row: Row, where: unknown): boolean {
    if (!where || typeof where !== "object") return true;
    for (const [key, condition] of Object.entries(where as Row)) {
      if (key === "AND") {
        if (!(condition as unknown[]).every((part) => matches(row, part))) return false;
        continue;
      }
      if (key === "OR") {
        if (!(condition as unknown[]).some((part) => matches(row, part))) return false;
        continue;
      }
      if (key === "NOT") {
        if (matches(row, condition)) return false;
        continue;
      }
      if (!valueMatches(row[key] ?? null, condition)) return false;
    }
    return true;
  }

  const byDateDesc = (field: string) => (a: Row, b: Row) =>
    (b[field] as Date).getTime() - (a[field] as Date).getTime() ||
    String(b.id).localeCompare(String(a.id));

  function query(rows: Row[], field: string, where: unknown, take?: number) {
    const matched = rows.filter((row) => matches(row, where)).sort(byDateDesc(field));
    return (take === undefined ? matched : matched.slice(0, take)).map((row) => ({ ...row }));
  }

  return {
    store,
    db: {
      mockAttempt: {
        findMany: async ({ where, take }: { where?: unknown; take?: number }) =>
          query(store.attempts, "completedAt", where, take),
      },
      personalTask: {
        findMany: async ({ where, take }: { where?: unknown; take?: number }) =>
          query(store.tasks, "createdAt", where, take),
      },
    },
  };
});

vi.mock("./db", () => ({ database: () => fake.db }));

const { runSearch } = await import("./search");

function attempt(id: string, name: string, minute: number) {
  return {
    id,
    userId: "u1",
    name,
    platform: "Testbook",
    type: "subject",
    notes: "",
    deletedAt: null,
    completedAt: new Date(Date.UTC(2026, 10, 1, 12, minute)),
  };
}

function task(id: string, title: string, minute: number) {
  return {
    id,
    userId: "u1",
    title,
    notes: null,
    status: "todo",
    dueDate: "2026-11-10",
    deletedAt: null,
    createdAt: new Date(Date.UTC(2026, 10, 1, 12, minute)),
  };
}

async function collect(type: "attempts" | "tasks", q: string, limit: number): Promise<string[]> {
  const seen: string[] = [];
  let cursors: Record<string, unknown> = {};
  for (let page = 0; page < 10; page += 1) {
    const response = await runSearch(
      { q, types: [type], limit },
      cursors as Parameters<typeof runSearch>[1],
      "u1",
    );
    seen.push(...(response.results[type]?.items.map((item) => item.id) ?? []));
    if (!response.hasMore) break;
    cursors = { [type]: response.results[type]?.cursor };
  }
  return seen;
}

beforeEach(() => {
  fake.store.attempts = [];
  fake.store.tasks = [];
});

describe("unified search pagination", () => {
  it("returns every matching mock attempt when a page ends inside a phase", async () => {
    fake.store.attempts = [
      attempt("a1", "Mock Test", 30),
      attempt("a2", "Mock Test", 20),
      attempt("a3", "Mock Test", 10),
    ];
    expect(await collect("attempts", "mock test", 2)).toEqual(["a1", "a2", "a3"]);
  });

  it("returns every matching personal task when a page ends inside a phase", async () => {
    fake.store.tasks = [task("t1", "Ratio", 30), task("t2", "Ratio", 20), task("t3", "Ratio", 10)];
    expect(await collect("tasks", "ratio", 2)).toEqual(["t1", "t2", "t3"]);
  });

  it("does not lose the first result of the next relevance phase", async () => {
    fake.store.attempts = [
      attempt("a1", "Mock", 30),
      attempt("a2", "Mock", 20),
      attempt("a3", "Mock test", 10),
    ];
    // Exact matches fill the page; the prefix match lives in the next phase.
    expect(await collect("attempts", "mock", 2)).toEqual(["a1", "a2", "a3"]);
  });
});
