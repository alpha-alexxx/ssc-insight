import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  planItemFindFirst: vi.fn(),
  planItemUpdate: vi.fn(),
  planItemDelete: vi.fn(),
  planItemAggregate: vi.fn(),
  studyPlanUpdate: vi.fn(),
}));

vi.mock("@/platform/db", () => ({
  database: () => ({
    $transaction: (handler: (tx: unknown) => Promise<unknown>) => mocks.transaction(handler),
  }),
}));

import { deleteItem, updateItem } from "./prisma-plan-store";

const PLAN_ID = "22222222-2222-4222-8222-222222222222";
const ITEM_ID = "33333333-3333-4333-8333-333333333333";
const USER_ID = "00000000-0000-4000-8000-000000000001";

beforeEach(() => {
  mocks.planItemFindFirst.mockReset();
  mocks.planItemUpdate.mockReset();
  mocks.planItemDelete.mockReset();
  mocks.planItemAggregate.mockReset();
  mocks.studyPlanUpdate.mockReset();
  mocks.transaction.mockImplementation(async (handler: (tx: unknown) => Promise<unknown>) =>
    handler({
      planItem: {
        findFirst: mocks.planItemFindFirst,
        update: mocks.planItemUpdate,
        delete: mocks.planItemDelete,
        aggregate: mocks.planItemAggregate,
      },
      studyPlan: { update: mocks.studyPlanUpdate },
    }),
  );
});

describe("plan item writes", () => {
  it("updateItem scopes the row to the owner AND a live plan", async () => {
    mocks.planItemFindFirst.mockResolvedValue(null);
    await expect(updateItem(USER_ID, PLAN_ID, ITEM_ID, { completed: true })).rejects.toMatchObject({
      status: 404,
    });
    expect(mocks.planItemFindFirst).toHaveBeenCalledWith({
      where: {
        id: ITEM_ID,
        planId: PLAN_ID,
        userId: USER_ID,
        plan: { deletedAt: null },
      },
      select: { id: true, date: true },
    });
    expect(mocks.planItemUpdate).not.toHaveBeenCalled();
  });

  it("deleteItem scopes the row to the owner AND a live plan", async () => {
    mocks.planItemFindFirst.mockResolvedValue(null);
    await expect(deleteItem(USER_ID, PLAN_ID, ITEM_ID)).rejects.toMatchObject({ status: 404 });
    expect(mocks.planItemFindFirst).toHaveBeenCalledWith({
      where: {
        id: ITEM_ID,
        planId: PLAN_ID,
        userId: USER_ID,
        plan: { deletedAt: null },
      },
      select: { id: true },
    });
    expect(mocks.planItemDelete).not.toHaveBeenCalled();
  });

  it("updateItem saves a live row and refreshes the range when its date moves", async () => {
    mocks.planItemFindFirst.mockResolvedValue({ id: ITEM_ID, date: "2026-12-30" });
    mocks.planItemUpdate.mockResolvedValue({
      id: ITEM_ID,
      planId: PLAN_ID,
      date: "2026-12-31",
      startMinute: null,
      durationMinutes: null,
      title: "Quant",
      kind: "practice",
      subject: null,
      url: null,
      notes: null,
      completed: true,
      position: 0,
    });
    mocks.planItemAggregate.mockResolvedValue({
      _min: { date: "2026-12-31" },
      _max: { date: "2026-12-31" },
    });
    const item = await updateItem(USER_ID, PLAN_ID, ITEM_ID, {
      date: "2026-12-31",
      completed: true,
    });
    expect(item.completed).toBe(true);
    expect(mocks.studyPlanUpdate).toHaveBeenCalledWith({
      where: { id: PLAN_ID },
      data: { startDate: "2026-12-31", endDate: "2026-12-31" },
    });
  });
});
