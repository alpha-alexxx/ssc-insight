import { describe, expect, it } from "vitest";
import { mutateTodo } from "./task-repository";

/**
 * `mutateTodo` is the single write path for personal tasks (PATCH /api/todos,
 * plan tasks, AI apply). A task's status is stored explicitly; editing an
 * unrelated field must never recompute it from the subtask array.
 */

type Row = Record<string, unknown> & { id: string };

function fakeTx(initial: Row) {
  let current: Row = { ...initial };
  const tx = {
    todoGroup: { findFirst: async () => null },
    personalTask: {
      findFirst: async () => current,
      updateMany: async ({ data }: { data: Record<string, unknown> }) => {
        const next: Row = { ...current };
        for (const [key, value] of Object.entries(data)) {
          if (value && typeof value === "object" && "increment" in value) {
            next[key] = Number(next[key] ?? 0) + Number((value as { increment: number }).increment);
          } else {
            next[key] = value;
          }
        }
        current = next;
        return { count: 1 };
      },
      findUniqueOrThrow: async () => current,
    },
  };
  return tx;
}

function taskRow(overrides: Record<string, unknown> = {}): Row {
  return {
    id: "t1",
    userId: "u1",
    title: "Revise ratio",
    notes: null,
    dueDate: "2026-11-10",
    url: null,
    resourceLabel: null,
    category: "revision",
    priority: "normal",
    status: "in_progress",
    subtasks: [
      { id: "s1", title: "One", completed: true },
      { id: "s2", title: "Two", completed: false },
    ],
    groupId: null,
    version: 3,
    createdAt: new Date("2026-11-01T00:00:00.000Z"),
    updatedAt: new Date("2026-11-01T00:00:00.000Z"),
    deletedAt: null,
    ...overrides,
  };
}

const asTx = (tx: unknown) => tx as Parameters<typeof mutateTodo>[0];

describe("personal task status preservation", () => {
  it("keeps an in-progress task in progress when a title is edited", async () => {
    const initial = taskRow();
    const tx = fakeTx(initial);
    const result = await mutateTodo(asTx(tx), "u1", "t1", {
      version: 3,
      title: "Revise ratio anew",
    });
    expect(result.title).toBe("Revise ratio anew");
    expect(result.status).toBe("in_progress");
    expect(result.subtasks).toEqual(initial.subtasks);
    expect(result.version).toBe(4);
  });

  it("keeps a stored todo status when only an unrelated field changes", async () => {
    const tx = fakeTx(
      taskRow({
        status: "todo",
        subtasks: [{ id: "s1", title: "One", completed: true }],
      }),
    );
    const result = await mutateTodo(asTx(tx), "u1", "t1", {
      version: 3,
      priority: "high",
    });
    expect(result.priority).toBe("high");
    expect(result.status).toBe("todo");
  });

  it("still completes/reopens when the caller explicitly changes completion", async () => {
    const tx = fakeTx(taskRow());
    const completed = await mutateTodo(asTx(tx), "u1", "t1", {
      version: 3,
      completed: true,
    });
    expect(completed.status).toBe("completed");
    expect(
      (completed.subtasks as { completed: boolean }[]).every((subtask) => subtask.completed),
    ).toBe(true);
  });
});
