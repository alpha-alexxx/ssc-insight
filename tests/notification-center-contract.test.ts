import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

function read(path: string) {
  return readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
}

const service = read("src/features/workspace/notifications.ts");
const route = read("src/app/api/notifications/route.ts");
const panel = read("src/features/workspace/client/workspace-notification-center.tsx");
const appShell = read("src/features/workspace/client/app-shell.tsx");
const inbox = read("src/components/notification-inbox.tsx");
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

test("the shared inbox keeps live attention beside retained activity", () => {
  assert.match(panel, /Study attention/);
  assert.match(appShell, /<NotificationInbox/);
  assert.match(appShell, /beforeList=\{/);
  assert.match(appShell, /onRead=\{onReadNotifications\}/);
  assert.match(appShell, /onArchive=\{onArchiveNotifications\}/);
  assert.match(inbox, /label=\{tab === "unread" \? "Unread notifications" : "All notifications"\}/);
  assert.match(inbox, /idle: "Read all"/);
  assert.match(inbox, /<SwipeActions/);
  assert.match(inbox, /id: "read"/);
  assert.match(inbox, /id: "archive"/);
  assert.match(inbox, /max=\{9\}/);
});

test("the notification trigger matches the header control and caps its count at 9+", () => {
  const bell = read("src/components/notification-bell.tsx");
  assert.match(bell, /max = 9/);
  assert.match(bell, /Math\.max\(16, size \* 0\.44\)/);
  assert.match(bell, /suffix=\{over \? "\+" : ""\}/);
  assert.match(bell, /right: dot \? size \* 0\.15 : -1/);
  assert.match(bell, /bg-primary font-semibold leading-none text-primary-foreground/);
  assert.match(bell, /aria-label=\{name\}/);
  assert.match(bell, /\$\{label\}, \$\{total\} unread/);
});

test("Read all is explicit, stateful and disabled when nothing is unread", () => {
  assert.match(inbox, /idle: "Read all"/);
  assert.match(inbox, /pending: "Reading"/);
  assert.match(inbox, /variant="outline"/);
  assert.match(inbox, /disabled=\{!unreadCount && markAll === "idle"\}/);
  assert.match(inbox, /onReset=\{\(\) => setMarkAll\("idle"\)\}/);
});

test("the phone navigation sheet closes before its Notifications item opens the inbox", () => {
  assert.match(
    appShell,
    /onOpenNotifications=\{\(\) => \{\s*setMobileOpen\(false\);\s*setNotificationsOpen\(true\);\s*\}\}[\s\S]{0,200}?variant="mobile"/,
    "the modal navigation sheet leaves the top layer before the inbox opens",
  );
});

test("swipe actions reuse the inbox mutations without duplicating keyboard controls", () => {
  const swipe = read("src/components/swipe-actions.tsx");
  const engine = read("src/components/use-swipe-row.ts");
  assert.match(inbox, /from "\.\/swipe-actions"/);
  assert.match(inbox, /<SwipeActions/);
  assert.match(inbox, /trailing=\{actions\}/);
  assert.match(inbox, /removes: true/);
  assert.match(swipe, /tabIndex=\{-1\}/, "swipe cells stay out of the tab order");
  assert.match(swipe, /aria-label=\{a\.label\}/, "pointer buttons remain keyboard reachable");
  assert.match(engine, /openRows\.forEach\(\(close\) =>/, "only one row opens at a time");
  assert.match(
    swipe,
    /onDragStart=\{\(e\) => \{[\s\S]*?e\.preventDefault\(\);[\s\S]*?\}\}/,
    "native link/image dragging cannot cancel the pointer swipe stream",
  );
  assert.match(
    swipe,
    /e\.stopPropagation\(\);/,
    "closing an open swipe row with Escape leaves the inbox open",
  );
  assert.match(
    inbox,
    /e\.key === "Escape" && expanded && !e\.defaultPrevented/,
    "the inbox ignores the Escape a swipe row already consumed",
  );
});

test("touch swipes use touch events that stop the browser from scrolling mid-gesture", () => {
  const swipe = read("src/components/swipe-actions.tsx");
  const engine = read("src/components/use-swipe-row.ts");
  assert.match(
    engine,
    /if \(e\.pointerType === "touch"\) return;/,
    "touch pointers defer to the touch listeners that can prevent scrolling",
  );
  assert.match(engine, /el\.addEventListener\("touchstart", touchStart, \{ passive: true \}\)/);
  assert.match(engine, /el\.addEventListener\("touchmove", touchMove, \{ passive: false \}\)/);
  assert.match(engine, /el\.addEventListener\("touchend", touchEnd, \{ passive: true \}\)/);
  assert.match(engine, /el\.addEventListener\("touchcancel", touchCancel, \{ passive: true \}\)/);
  assert.match(
    engine,
    /if \(d\.started && e\.cancelable\) e\.preventDefault\(\);/,
    "once the swipe is horizontal, the browser must not scroll or cancel it",
  );
  assert.match(
    engine,
    /if \(stopScroll && stopScroll\.cancelable\) stopScroll\.preventDefault\(\);/,
    "the move that crosses the slop locks the gesture horizontally",
  );
  assert.match(
    swipe,
    /touch-pan-y select-none overflow-hidden \[-webkit-touch-callout:none\]/,
    "the row disables text selection and callouts so iOS does not steal the drag",
  );
});
