import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const service = read("src/features/workspace/notifications.ts");
const route = read("src/app/api/notifications/route.ts");
const panel = read("src/features/workspace/client/workspace-notification-center.tsx");
const schema = read("prisma/schema.prisma");

test("the notification center has no browser-created activity endpoint", () => {
  assert.match(route, /export const GET = defineRoute/);
  assert.match(route, /export const PATCH = defineRoute/);
  assert.doesNotMatch(route, /export const POST/);
  assert.doesNotMatch(panel, /sourceKey|workspaceNotification/);
});

test("activity receipts are owner-scoped and retry-safe", () => {
  assert.match(schema, /@@unique\(\[userId, sourceKey\]\)/);
  assert.match(service, /where: \{ userId_sourceKey: \{ userId, sourceKey: value\.sourceKey \} \}/);
  assert.match(service, /create: \{ userId, \.\.\.value \}/);
  assert.match(service, /where: \{ id: mutation\.id, userId, dismissedAt: null \}/);
  assert.match(service, /where: \{ userId, dismissedAt: null, readAt: null \}/);
});

test("attention stays current and activity is bounded to 90 days", () => {
  assert.match(service, /90 \* 24 \* 60 \* 60 \* 1000/);
  assert.match(service, /createdAt: \{ gte: since \}/);
  assert.match(service, /key: `task:\$\{task\.id\}:overdue:\$\{task\.dueDate\}`/);
  assert.match(service, /key: `plan:\$\{item\.id\}:today:\$\{today\}`/);
  assert.doesNotMatch(service, /workspaceNotification\.create/);
});

test("the panel separates live attention from retained activity", () => {
  assert.match(panel, /Study attention/);
  assert.match(panel, /Recent activity/);
  assert.match(panel, /Mark all read/);
  assert.match(panel, /action: "dismiss"/);
  assert.match(panel, /action: "mark-read"/);
});
