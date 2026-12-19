import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import { StatusBars } from "../src/components/ui/status-bars";

test("recorded status history can show its time window without repeating the live verdict", () => {
  const html = renderToStaticMarkup(
    createElement(StatusBars, {
      title: "Recorded availability",
      showSummary: false,
      services: [
        {
          id: "api",
          name: "API",
          status: "operational",
          days: [],
        },
      ],
    }),
  );

  assert.ok(html.includes("Recorded availability"));
  assert.ok(!html.includes("All systems operational"));
  assert.ok(html.includes("Services"));
});

test("status loading exposes the route-table header at its real table breakpoint", async () => {
  const { readFileSync } = await import("node:fs");
  const loader = readFileSync(
    new URL("../src/app/(workspace)/status/loading.tsx", import.meta.url),
    "utf8",
  );
  assert.match(loader, /@min-\[34rem\]:flex/);
  assert.doesNotMatch(loader, /@max-\[34rem\]:hidden/);
});
