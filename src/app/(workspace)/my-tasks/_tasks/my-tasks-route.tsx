"use client";
import { MyTasksView } from "./my-tasks-view";

/**
 * Client shell for `/my-tasks` — the personal task workspace. Purely todos:
 * the study plan stays on /plan and /calendar, so no plan payload is mounted
 * here.
 */
export function MyTasksRoute() {
  return (
    <div className="mx-auto w-full max-w-[1560px]">
      <MyTasksView />
    </div>
  );
}
