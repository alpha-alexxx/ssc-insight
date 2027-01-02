"use client";

/* eslint-disable @next/next/no-img-element -- Avatar URLs may come from unbounded remote hosts. */

import * as React from "react";
import Link from "next/link";
import { SwipeActions, type SwipeAction } from "./swipe-actions";
import { NumberRoll } from "./number-roll";
import { NotificationBell } from "./notification-bell";
import { RelativeTime, toTime, type DateLike } from "./relative-time";
import { StatusButton, type ActionStatus } from "./status-button";
import { TextMorph } from "./text-morph";
import { Icon } from "./ui/icon";
import { useRowMotion } from "./use-row-motion";

/* ─────────────────────────────────────────────────────────
 * NOTIFICATION INBOX: the bell, done properly
 *
 *   arrive    a new notification rings the bell (a short swing
 *             from its top) and the count rolls; if the inbox is
 *             open it fades in on top while the rest glide down
 *   open      the bell's own circle grows into the inbox: size
 *             and corners ease, the bell fades into the list,
 *             and it folds back the same way
 *   tabs      Unread / All, the highlight sliding between them;
 *             Unread counts as you go
 *   read      opening a notification reads it; the dot shrinks,
 *             the title settles to grey, and in Unread the row
 *             folds away a moment later. Mark all read does
 *             them together
 *   archive   the row folds away and the rest glide up
 *   empty     "You're all caught up", with a drawn check
 *
 * Items are plain records; subscribe() feeds new ones from
 * Knock, Novu, Supabase Realtime or your own stream.
 * ───────────────────────────────────────────────────────── */

export type { DateLike };

export interface InboxItem {
  id: string;
  title: string;
  body?: string;
  at: DateLike;
  read?: boolean;
  actor?: { name: string; image?: string };
  /** Where opening it goes. */
  href?: string;
}

export interface NotificationInboxProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "defaultValue" | "onChange"
> {
  value?: InboxItem[];
  defaultValue?: InboxItem[];
  onValueChange?: (items: InboxItem[]) => void;
  /** Feeds new notifications: call push with one or many; return a function that stops it. */
  subscribe?: (push: (items: InboxItem | InboxItem[]) => void) => () => void;
  /** Saves read state. Throw to put it back. */
  onRead?: (ids: string[], read: boolean) => Promise<unknown> | unknown;
  /** Marks everything read in one write. Without it, `onRead` receives every unread id. */
  onReadAll?: () => Promise<unknown> | unknown;
  onArchive?: (ids: string[]) => Promise<unknown> | unknown;
  /** The first read is still on its way, so nothing is known to be empty yet. */
  pending?: boolean;
  /** The last read failed. The inbox says so rather than claiming to be empty. */
  failed?: boolean;
  onRetry?: () => void;
  /** `beforeList` is showing work that still needs attention. */
  hasAttention?: boolean;
  /** Called when a notification is opened (after it's marked read). */
  onOpen?: (item: InboxItem) => void;
  /** Hide the mark-unread action when the backing store only supports marking read. */
  allowMarkUnread?: boolean;
  /** Older notifications, newest first; an empty list means there are no more. */
  loadMore?: (before: InboxItem) => Promise<InboxItem[]>;
  /** Which edge of the bell the inbox lines up with. */
  align?: "end" | "start";
  label?: string;
  defaultOpen?: boolean;
  /** Controlled open state, allowing other workspace actions to open this same inbox. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** App-owned live attention content shown above retained activity. */
  beforeList?: React.ReactNode;
}

type Phase = "closed" | "opening" | "open" | "closing";

const EASE = "cubic-bezier(0.16,1,0.3,1)";
const DURATION = 460;
const WIDTH = 384;
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const NONE: InboxItem[] = [];

const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (onChange: () => void) => {
  const query = window.matchMedia(reducedQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};
const useReducedMotion = () =>
  React.useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => false,
  );

const DAY = 86_400_000;
const groupOf = (at: DateLike) => {
  const t = new Date(toTime(at));
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = today.getTime();
  return t.getTime() >= start ? "Today" : t.getTime() >= start - DAY ? "Yesterday" : "Earlier";
};

function Avatar({ item }: { item: InboxItem }) {
  if (item.actor?.image)
    return (
      <img
        src={item.actor.image}
        alt=""
        className="size-7 shrink-0 rounded-full object-cover shadow-[0_0_0_1px_var(--border)]"
      />
    );
  const letters = (item.actor?.name ?? "•")
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-xs font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]"
    >
      {letters}
    </span>
  );
}

interface RowProps {
  item: InboxItem;
  canArchive: boolean;
  allowMarkUnread: boolean;
  act: React.RefObject<{
    open: (i: InboxItem) => void;
    read: (i: InboxItem, read: boolean) => Promise<void>;
    archive: (i: InboxItem) => Promise<void>;
  }>;
}

const Row = React.memo(function Row({ item, canArchive, allowMarkUnread, act }: RowProps) {
  const unread = !item.read;
  const actions: SwipeAction[] = [];
  if (unread || allowMarkUnread) {
    actions.push({
      id: "read",
      label: unread ? "Mark read" : "Mark unread",
      icon: <Icon name={unread ? "check" : "mail"} size={16} tone="current" />,
      tone: "primary",
      onAction: () => act.current.read(item, unread),
    });
  }
  if (canArchive) {
    actions.push({
      id: "archive",
      label: "Archive",
      icon: <Icon name="archive" size={16} className="size-4" />,
      tone: "neutral",
      removes: true,
      onAction: () => act.current.archive(item),
    });
  }

  const bodyClass = `flex w-full cursor-pointer items-start gap-3 rounded-[var(--radius-card)] text-left ${FOCUS}`;
  const body = (
    <>
      <span className="relative mt-0.5">
        <Avatar item={item} />
      </span>
      <span className="min-w-0 flex-1 py-0.5">
        <span
          className={`block text-[0.8125rem] leading-[1.4] transition-colors duration-500 ${unread ? "font-medium text-foreground" : "text-muted-foreground"}`}
        >
          {item.title}
          <span className="sr-only">{unread ? ", unread" : ""}</span>
        </span>
        {item.body && (
          <span className="mt-0.5 line-clamp-2 block text-[0.75rem] leading-[1.45] text-muted-foreground">
            {item.body}
          </span>
        )}
      </span>
    </>
  );

  return (
    <li data-row-id={item.id}>
      <SwipeActions
        label={`Notification: ${item.title}`}
        trailing={actions}
        meta={<RelativeTime date={item.at} />}
        divider={false}
        disabled={actions.length === 0}
        className="[--swipe-row-bg:var(--popover)]"
      >
        {/* A client-side link: a full page load would drop uploads and streamed replies. */}
        {item.href ? (
          <Link href={item.href} onClick={() => act.current.open(item)} className={bodyClass}>
            {body}
          </Link>
        ) : (
          <button type="button" onClick={() => act.current.open(item)} className={bodyClass}>
            {body}
          </button>
        )}
      </SwipeActions>
    </li>
  );
});

export function NotificationInbox({
  value,
  defaultValue = NONE,
  onValueChange,
  subscribe,
  onRead,
  onReadAll,
  onArchive,
  pending = false,
  failed = false,
  onRetry,
  hasAttention = false,
  onOpen,
  loadMore,
  align = "end",
  label = "Inbox",
  defaultOpen = false,
  allowMarkUnread = true,
  open: controlledOpen,
  onOpenChange,
  beforeList,
  className = "",
  ...props
}: NotificationInboxProps) {
  const reduced = useReducedMotion();
  const id = React.useId();
  const [inner, setInner] = React.useState(defaultValue);
  const items = value ?? inner;
  const [phase, setPhase] = React.useState<Phase>(defaultOpen ? "open" : "closed");
  const [tab, setTab] = React.useState<"unread" | "all">("unread");
  const [leaving, setLeaving] = React.useState<string[]>([]);
  const [markAll, setMarkAll] = React.useState<ActionStatus>("idle");
  const [loading, setLoading] = React.useState(false);
  const [noMore, setNoMore] = React.useState(!loadMore);
  const [panelHeight, setPanelHeight] = React.useState(0);
  const [fit, setFit] = React.useState({ width: WIDTH, shift: 0 });
  const [announce, setAnnounce] = React.useState("");
  const [bar, setBar] = React.useState({ left: 0, width: 0, ready: false });
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const returnFocusRef = React.useRef<HTMLElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const listRef = React.useRef<HTMLUListElement>(null);
  const ghostRef = React.useRef<HTMLDivElement>(null);
  const tabRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const timer = React.useRef(0);
  const latest = React.useRef(items);
  React.useLayoutEffect(() => {
    latest.current = items;
  });
  const expanded = phase === "open";
  const mounted = phase !== "closed";

  const commit = React.useCallback(
    (next: InboxItem[]) => {
      if (value === undefined) setInner(next);
      onValueChange?.(next);
    },
    [value, onValueChange],
  );

  const unreadCount = items.filter((i) => !i.read).length;
  const shown = items.filter((i) => tab === "all" || !i.read || leaving.includes(i.id));
  const rows: ({ kind: "head"; key: string } | { kind: "item"; item: InboxItem })[] = [];
  let lastGroup = "";
  for (const item of shown) {
    const g = groupOf(item.at);
    if (g !== lastGroup) rows.push({ kind: "head", key: `head-${g}` });
    lastGroup = g;
    rows.push({ kind: "item", item });
  }
  const ranks = new Map(rows.map((r, i) => [r.kind === "head" ? r.key : r.item.id, i]));
  useRowMotion(listRef, { reduced, ranks, ghosts: ghostRef, resetKey: tab });

  React.useEffect(() => {
    if (!subscribe) return;
    return subscribe((incoming) => {
      const list = Array.isArray(incoming) ? incoming : [incoming];
      const fresh = list.filter((n) => !latest.current.some((i) => i.id === n.id));
      if (!fresh.length) return;
      commit([...fresh, ...latest.current]);
      setAnnounce(
        fresh.length === 1 ? `New: ${fresh[0].title}` : `${fresh.length} new notifications`,
      );
    });
  }, [subscribe, commit]);

  const measureFit = React.useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const r = wrap.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const width = Math.min(WIDTH, vw - 24);
    // Lined up with the bell's edge, nudged back on screen.
    const shift =
      align === "end"
        ? Math.max(0, 12 - (r.right - width))
        : Math.min(0, vw - 12 - (r.left + width));
    setFit((f) => (f.width === width && f.shift === shift ? f : { width, shift }));
  }, [align]);

  // Opened from the start: fit it to the screen before the first paint.
  React.useLayoutEffect(() => {
    if (defaultOpen) measureFit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const open = React.useCallback(() => {
    if (phase === "open" || phase === "opening") return;
    if (document.activeElement instanceof HTMLElement)
      returnFocusRef.current = document.activeElement;
    onOpenChange?.(true);
    window.clearTimeout(timer.current);
    measureFit();
    setPhase(reduced ? "open" : "opening");
  }, [measureFit, onOpenChange, phase, reduced]);
  const close = React.useCallback(
    (refocus = true) => {
      onOpenChange?.(false);
      window.clearTimeout(timer.current);
      if (refocus) {
        const origin = returnFocusRef.current;
        if (origin?.isConnected) origin.focus({ preventScroll: true });
        else
          wrapRef.current
            ?.querySelector<HTMLButtonElement>("button")
            ?.focus({ preventScroll: true });
      }
      if (reduced) return setPhase("closed");
      setPhase("closing");
      timer.current = window.setTimeout(() => setPhase("closed"), DURATION);
    },
    [onOpenChange, reduced],
  );

  React.useEffect(() => {
    if (controlledOpen === undefined) return;
    const frame = window.requestAnimationFrame(() => {
      if (controlledOpen && (phase === "closed" || phase === "closing")) {
        if (document.activeElement instanceof HTMLElement)
          returnFocusRef.current = document.activeElement;
        window.clearTimeout(timer.current);
        measureFit();
        setPhase(reduced ? "open" : "opening");
      } else if (!controlledOpen && (phase === "open" || phase === "opening")) {
        window.clearTimeout(timer.current);
        if (reduced) setPhase("closed");
        else {
          setPhase("closing");
          timer.current = window.setTimeout(() => setPhase("closed"), DURATION);
        }
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [controlledOpen, measureFit, phase, reduced]);

  React.useEffect(() => {
    if (phase !== "opening") return;
    let inner = 0;
    const outer = requestAnimationFrame(
      () => (inner = requestAnimationFrame(() => setPhase("open"))),
    );
    return () => {
      cancelAnimationFrame(outer);
      cancelAnimationFrame(inner);
    };
  }, [phase]);
  React.useEffect(() => () => window.clearTimeout(timer.current), []);

  React.useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const measure = () => setPanelHeight(panel.offsetHeight);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(panel);
    return () => observer.disconnect();
  }, [mounted]);

  React.useLayoutEffect(() => {
    const b = tabRefs.current[tab];
    if (!b) return;
    setBar((p) =>
      p.left === b.offsetLeft && p.width === b.offsetWidth
        ? p
        : { left: b.offsetLeft, width: b.offsetWidth, ready: p.width > 0 },
    );
  }, [tab, mounted, unreadCount]);

  React.useEffect(() => {
    if (expanded) tabRefs.current[tab]?.focus({ preventScroll: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [expanded]);

  React.useEffect(() => {
    if (!expanded) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [expanded, close]);

  const setRead = async (ids: string[], read: boolean) => {
    const before = latest.current;
    commit(before.map((i) => (ids.includes(i.id) ? { ...i, read } : i)));
    if (read && tab === "unread") {
      // Read rows stay a moment in Unread, then fold away.
      setLeaving((l) => [...l, ...ids]);
      window.setTimeout(() => setLeaving((l) => l.filter((x) => !ids.includes(x))), 900);
    }
    try {
      await onRead?.(ids, read);
    } catch (error) {
      commit(latest.current.map((i) => (ids.includes(i.id) ? { ...i, read: !read } : i)));
      throw error;
    }
  };

  const act = React.useRef<RowProps["act"]["current"]>(null!);
  React.useLayoutEffect(() => {
    act.current = {
      open: (item) => {
        if (!item.read) void setRead([item.id], true).catch(() => undefined);
        onOpen?.(item);
        // The destination takes over, so focus is not pulled back to the bell.
        if (item.href) close(false);
      },
      read: async (item, read) => {
        await setRead([item.id], read);
      },
      archive: async (item) => {
        try {
          await onArchive?.([item.id]);
          commit(latest.current.filter((i) => i.id !== item.id));
        } catch (error) {
          throw error;
        }
      },
    };
  });

  const readAll = async () => {
    const ids = latest.current.filter((i) => !i.read).map((i) => i.id);
    if (!ids.length) return;
    setMarkAll("pending");
    try {
      if (onReadAll) {
        await onReadAll();
        commit(latest.current.map((i) => (i.read ? i : { ...i, read: true })));
      } else await setRead(ids, true);
      setMarkAll("success");
      setAnnounce("All marked read.");
    } catch {
      setMarkAll("error");
    }
  };

  const more = async () => {
    const last = latest.current[latest.current.length - 1];
    if (!loadMore || !last || loading) return;
    setLoading(true);
    try {
      const older = await loadMore(last);
      if (!older.length) setNoMore(true);
      else
        commit([
          ...latest.current,
          ...older.filter((o) => !latest.current.some((i) => i.id === o.id)),
        ]);
    } finally {
      setLoading(false);
    }
  };

  const width = expanded ? fit.width : 36;
  const height = expanded ? panelHeight : 36;
  const empty = !shown.length && !pending && !failed;
  // "All caught up" beside overdue work would be untrue.
  const celebrate = empty && !hasAttention;

  return (
    <div
      ref={wrapRef}
      className={`relative inline-flex ${className}`}
      onKeyDown={(e) => {
        if (e.key === "Escape" && expanded && !e.defaultPrevented) {
          e.preventDefault();
          close();
        }
      }}
      {...props}
    >
      <NotificationBell
        count={unreadCount}
        max={9}
        size={36}
        label={label}
        aria-haspopup="dialog"
        aria-expanded={expanded}
        aria-controls={mounted ? `${id}-panel` : undefined}
        onClick={() => (expanded ? close() : open())}
        className="size-9"
      />

      {mounted && (
        <div
          id={`${id}-panel`}
          role="dialog"
          aria-label={label}
          className="absolute top-0 z-40 overflow-hidden bg-popover text-popover-foreground"
          style={{
            [align === "end" ? "right" : "left"]: expanded
              ? align === "end"
                ? -fit.shift
                : fit.shift
              : 0,
            width,
            height,
            borderRadius: expanded ? 16 : 18,
            boxShadow: "inset 0 0 0 0.0625rem var(--border)",
            transition: reduced
              ? "none"
              : `width ${DURATION}ms ${EASE}, height ${DURATION}ms ${EASE}, right ${DURATION}ms ${EASE}, left ${DURATION}ms ${EASE}, border-radius ${DURATION}ms ${EASE}`,
          }}
        >
          {/* The bell, fading as its circle grows into the inbox. */}
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute top-0 grid size-9 place-items-center ${align === "end" ? "right-0" : "left-0"}`}
            style={{
              opacity: expanded ? 0 : 1,
              transition: reduced
                ? "none"
                : `opacity ${expanded ? 140 : 260}ms ${EASE} ${expanded ? 0 : 140}ms`,
            }}
          >
            <Icon name="bell" size={16} className="size-4" />
          </span>

          <div
            ref={panelRef}
            inert={!expanded}
            className={`absolute top-0 ${align === "end" ? "right-0" : "left-0"}`}
            style={{
              width: fit.width,
              opacity: expanded ? 1 : 0,
              transition: reduced
                ? "none"
                : `opacity ${expanded ? 280 : 120}ms ${EASE} ${expanded ? 100 : 0}ms`,
            }}
          >
            <div className="flex items-center gap-2 px-3 pt-3 pb-2">
              <div role="tablist" aria-label={label} className="relative flex items-center gap-0.5">
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-0 h-7 rounded-full bg-accent shadow-[inset_0_0_0_1px_var(--border)]"
                  style={{
                    width: bar.width,
                    transform: `translateX(${bar.left}px)`,
                    transition:
                      bar.ready && !reduced
                        ? `transform 360ms ${EASE}, width 360ms ${EASE}`
                        : "none",
                  }}
                />
                {(["unread", "all"] as const).map((t) => (
                  <button
                    key={t}
                    ref={(el) => {
                      tabRefs.current[t] = el;
                    }}
                    type="button"
                    role="tab"
                    id={`${id}-tab-${t}`}
                    aria-controls={`${id}-list`}
                    aria-selected={tab === t}
                    tabIndex={tab === t ? 0 : -1}
                    onClick={() => setTab(t)}
                    onKeyDown={(e) => {
                      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                      e.preventDefault();
                      const next = t === "unread" ? "all" : "unread";
                      setTab(next);
                      tabRefs.current[next]?.focus();
                    }}
                    className={`relative inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-full px-3 text-[0.78125rem] font-medium transition-colors ${FOCUS} ${tab === t ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {t === "unread" ? "Unread" : "All"}
                    {t === "unread" && (
                      <span className="text-xs font-normal text-muted-foreground tabular-nums">
                        <NumberRoll value={unreadCount} />
                      </span>
                    )}
                  </button>
                ))}
              </div>
              <span className="ml-auto" />
              {onRead && (
                <StatusButton
                  size="sm"
                  variant="outline"
                  status={markAll}
                  labels={{
                    idle: "Read all",
                    pending: "Reading",
                    success: "All read",
                    error: "Try again",
                  }}
                  disabled={!unreadCount && markAll === "idle"}
                  onClick={readAll}
                  onReset={() => setMarkAll("idle")}
                  className="shrink-0 disabled:opacity-40"
                />
              )}
              <button
                type="button"
                aria-label={`Close ${label.toLowerCase()}`}
                onClick={() => close()}
                className={`relative grid size-7 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-accent hover:text-foreground ${FOCUS}`}
              >
                <Icon name="close" size={14} className="size-3.5" />
              </button>
            </div>

            <div
              className="max-h-[min(26rem,calc(100dvh_-_10rem))] overflow-y-auto overscroll-contain px-1.5 pb-1.5"
              role="tabpanel"
              id={`${id}-list`}
              aria-labelledby={`${id}-tab-${tab}`}
            >
              {failed && (
                <div
                  role="alert"
                  className="mx-1.5 mb-1.5 flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-border px-3 py-2"
                >
                  <p className="min-w-0 flex-1 basis-40 text-[0.8125rem] leading-[1.4] text-foreground">
                    {items.length
                      ? "Couldn't refresh. Showing the last updates."
                      : "Couldn't load notifications."}
                  </p>
                  {onRetry && (
                    <button
                      type="button"
                      onClick={onRetry}
                      className={`relative inline-flex h-7 shrink-0 cursor-pointer items-center rounded-full border border-border px-3 text-[0.75rem] font-medium text-foreground transition-colors before:absolute before:-inset-2 before:content-[''] hover:bg-accent ${FOCUS}`}
                    >
                      Try again
                    </button>
                  )}
                </div>
              )}
              {beforeList}
              {pending && !failed && (
                <p
                  role="status"
                  className="px-3 py-6 text-center text-[0.8125rem] text-muted-foreground"
                >
                  Loading notifications…
                </p>
              )}
              {empty && hasAttention && (
                <p className="px-3 py-3 text-[0.75rem] text-muted-foreground">
                  {tab === "unread" ? "No unread updates." : "No updates yet."}
                </p>
              )}
              <div className="relative">
                <ul
                  ref={listRef}
                  aria-label={tab === "unread" ? "Unread notifications" : "All notifications"}
                  className="relative"
                >
                  {rows.map((r) =>
                    r.kind === "head" ? (
                      <li
                        key={r.key}
                        data-row-id={r.key}
                        aria-hidden="true"
                        className="px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground"
                      >
                        {r.key.slice(5)}
                      </li>
                    ) : (
                      <Row
                        key={r.item.id}
                        item={r.item}
                        canArchive={Boolean(onArchive)}
                        allowMarkUnread={allowMarkUnread}
                        act={act}
                      />
                    ),
                  )}
                </ul>
                <div
                  ref={ghostRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                />
              </div>

              <div
                inert={!celebrate}
                className="grid"
                style={{
                  gridTemplateRows: celebrate ? "1fr" : "0fr",
                  opacity: celebrate ? 1 : 0,
                  transition: reduced
                    ? "none"
                    : `grid-template-rows 420ms ${EASE}, opacity 300ms ${EASE} ${celebrate ? 120 : 0}ms`,
                }}
              >
                <div className="min-h-0 min-w-0 overflow-clip">
                  <div className="flex flex-col items-center gap-2 py-9 text-center">
                    <span className="grid size-9 place-items-center rounded-full text-success shadow-[inset_0_0_0_1px_var(--border)]">
                      <Icon
                        name="check"
                        size={16}
                        className="size-4"
                        active={celebrate && expanded}
                        animateOnHover={false}
                      />
                    </span>
                    <p className="text-[0.8125rem] font-medium">
                      {tab === "unread" ? "You're all caught up" : "Nothing here yet"}
                    </p>
                    <p className="text-[0.75rem] text-muted-foreground">
                      {tab === "unread"
                        ? "New notifications will show up here."
                        : "When something happens, you'll hear about it here."}
                    </p>
                  </div>
                </div>
              </div>

              {loadMore && !noMore && tab === "all" && shown.length > 0 && (
                <div className="flex justify-center py-1.5">
                  <button
                    type="button"
                    onClick={more}
                    aria-busy={loading || undefined}
                    className={`h-7 cursor-pointer rounded-full px-3 text-[0.75rem] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground ${FOCUS}`}
                  >
                    <TextMorph>{loading ? "Loading" : "Show older"}</TextMorph>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <span className="sr-only" role="status">
        {announce}
      </span>
    </div>
  );
}
