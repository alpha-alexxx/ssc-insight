import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test, type TestContext } from "node:test";
import * as React from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TodoToolRun, TodoWindow } from "@/features/tasks/client/ai-composer";

const RANGE: TodoWindow = { date: "2027-01-10", endDate: "2027-01-14" };
const REQUEST = { prompt: "Revise algebra around the synthetic mock", ...RANGE };

// Next normally owns CSS imports; they do not participate in payload behavior.
const require = createRequire(import.meta.url);
const { JSDOM } = require("jsdom") as {
  JSDOM: new (
    html: string,
    options: { url: string; pretendToBeVisual: true },
  ) => { window: Window & typeof globalThis };
};
require.extensions[".css"] = (module) => {
  module.exports = {};
};

function installDom() {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", {
    url: "http://localhost/ask",
    pretendToBeVisual: true,
  });
  const media = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
  Object.defineProperty(dom.window, "matchMedia", {
    configurable: true,
    writable: true,
    value: media,
  });
  const globals = {
    window: dom.window,
    document: dom.window.document,
    navigator: dom.window.navigator,
    HTMLElement: dom.window.HTMLElement,
    Element: dom.window.Element,
    Node: dom.window.Node,
    MutationObserver: dom.window.MutationObserver,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
    getComputedStyle: dom.window.getComputedStyle,
    requestAnimationFrame: dom.window.requestAnimationFrame.bind(dom.window),
    cancelAnimationFrame: dom.window.cancelAnimationFrame.bind(dom.window),
    IS_REACT_ACT_ENVIRONMENT: true,
    matchMedia: media,
  };
  const previous = Object.fromEntries(
    Object.entries(globals).map(([key, value]) => {
      const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
      Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
      return [key, descriptor];
    }),
  );
  return () => {
    dom.window.close();
    for (const [key, descriptor] of Object.entries(previous)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  };
}

function mockTodoReads(t: TestContext) {
  const posts: { url: string; body: Record<string, unknown> }[] = [];
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/todos?") && (!init?.method || init.method === "GET")) {
      return Response.json({ data: { items: [], groups: [], total: 0 } });
    }
    assert.equal(init?.method, "POST");
    posts.push({ url, body: JSON.parse(String(init.body)) });
    return Response.json(
      { error: { code: "AI_PROVIDER_ERROR", message: "Synthetic failure; nothing was saved." } },
      { status: 502 },
    );
  });
  return posts;
}

async function mount(t: TestContext, element: React.ReactElement, cleanupDom: () => void) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const query = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60000 } },
  });
  const render = (next: React.ReactElement) =>
    React.act(async () => {
      root.render(<QueryClientProvider client={query}>{next}</QueryClientProvider>);
      await Promise.resolve();
    });
  t.after(async () => {
    await React.act(async () => root.unmount());
    query.clear();
    host.remove();
    cleanupDom();
  });
  await render(element);
  return {
    host,
    click: async (predicate: (button: HTMLButtonElement) => boolean) => {
      const button = [...document.querySelectorAll("button")].find(predicate);
      assert.ok(
        button,
        `Expected the requested control; rendered text: ${document.body.textContent?.slice(0, 300)}`,
      );
      await React.act(async () => {
        button.click();
        await Promise.resolve();
      });
    },
  };
}

test("Todo scope Apply changes only its synthetic draft; it never sends a write", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date(2027, 0, 10, 12) });
  const posts = mockTodoReads(t);
  const { TodoSchedulePicker } =
    await import("../src/app/(workspace)/ask/_ask/todo-schedule-picker");
  const cleanupDom = installDom();
  const ranges: TodoWindow[] = [];
  const view = await mount(
    t,
    <TodoSchedulePicker value={RANGE} onValueChange={(value) => ranges.push(value)} />,
    cleanupDom,
  );

  // The actual shared picker owns draft selection and its explicit Apply gate.
  await view.click(
    (button) => button.getAttribute("aria-label")?.startsWith("Change task schedule,") ?? false,
  );
  const today = new Date();
  const localDate = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const expected = { date: localDate(today), endDate: localDate(today) };
  await view.click((button) => button.textContent?.trim() === "Today");
  assert.equal(posts.length, 0, "Draft selection must not call an endpoint");
  await view.click((button) => button.textContent?.trim() === "Apply");

  assert.deepEqual(ranges, [expected]);
  assert.equal(posts.length, 0, "Scope Apply must not generate or persist a task");
});

test("a synthetic Todo run and Retry retain the exact prompt and scoped dates", async (t) => {
  const posts = mockTodoReads(t);
  const { TodoAiComposer } = await import("../src/features/tasks/client/ai-composer");
  const cleanupDom = installDom();
  const run: TodoToolRun = {
    id: "synthetic-run-1",
    ...REQUEST,
    signal: new AbortController().signal,
  };
  const view = await mount(
    t,
    <TodoAiComposer variant="panel" configured range={RANGE} run={run} />,
    cleanupDom,
  );
  assert.deepEqual(posts[0], { url: "/api/ai/todos", body: REQUEST });
  const retry = () => view.click((button) => button.textContent?.includes("Retry") ?? false);
  await retry();

  assert.deepEqual(posts, [
    { url: "/api/ai/todos", body: REQUEST },
    { url: "/api/ai/todos", body: REQUEST },
  ]);
  assert.equal(
    posts.some(({ url }) => url === "/api/todos/apply"),
    false,
    "Neither generation nor Retry may bypass explicit Apply",
  );
});
