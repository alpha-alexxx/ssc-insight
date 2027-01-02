// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { pushWithIntent } from "@/features/workspace/client/navigation-intent";

const { router } = vi.hoisted(() => ({ router: { push: vi.fn(), replace: vi.fn() } }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

import { useLeaveGuard } from "./use-leave-guard";

function Page({ dirty }: { dirty: boolean }) {
  const guard = useLeaveGuard(dirty);
  return (
    <>
      <output>{guard.asking ? "asking" : "quiet"}</output>
      <button onClick={guard.stay}>stay</button>
      <button onClick={guard.leave}>leave</button>
      <a href="/history?x=1">history</a>
      <a href="#main-content">skip</a>
    </>
  );
}

afterEach(cleanup);
beforeEach(() => {
  router.push.mockReset();
  router.replace.mockReset();
  window.history.pushState(null, "", "/settings");
});

it("lets everything through when nothing is unsaved", () => {
  render(<Page dirty={false} />);
  act(() => pushWithIntent(router, "/dashboard"));
  expect(router.push).toHaveBeenCalledWith("/dashboard");
  expect(screen.getByText("quiet")).toBeInTheDocument();
});

it("holds a guarded push, then continues to the same place", () => {
  render(<Page dirty />);
  act(() => pushWithIntent(router, "/dashboard"));
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getByText("asking")).toBeInTheDocument();
  fireEvent.click(screen.getByText("leave"));
  expect(router.replace).toHaveBeenCalledWith("/dashboard");
});

it("holds links but not in-page anchors", () => {
  render(<Page dirty />);
  fireEvent.click(screen.getByText("skip"));
  expect(screen.getByText("quiet")).toBeInTheDocument();
  fireEvent.click(screen.getByText("history"));
  expect(screen.getByText("asking")).toBeInTheDocument();
  fireEvent.click(screen.getByText("stay"));
  expect(screen.getByText("quiet")).toBeInTheDocument();
  expect(router.push).not.toHaveBeenCalled();
  expect(router.replace).not.toHaveBeenCalled();
});

it("asks on Back while still on the page, and asks again after staying", async () => {
  render(<Page dirty />);
  act(() => window.history.back());
  await waitFor(() => expect(screen.getByText("asking")).toBeInTheDocument());
  expect(window.location.pathname).toBe("/settings");
  fireEvent.click(screen.getByText("stay"));
  expect(screen.getByText("quiet")).toBeInTheDocument();
  act(() => window.history.back());
  await waitFor(() => expect(screen.getByText("asking")).toBeInTheDocument());
});

it("does not charge an extra Back once the edits are saved", async () => {
  window.history.replaceState(null, "", "/dashboard");
  window.history.pushState(null, "", "/settings");
  const { rerender } = render(<Page dirty />);
  rerender(<Page dirty={false} />);
  act(() => window.history.back());
  await waitFor(() => expect(window.location.pathname).toBe("/dashboard"));
  expect(screen.getByText("quiet")).toBeInTheDocument();
});
