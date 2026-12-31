"use client";

import * as React from "react";
import { DropdownMenu, type MenuEntry } from "@/components/ui/dropdown-menu";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { SearchInput } from "@/components/ui/search-input";

/* ─────────────────────────────────────────────────────────
 * CHAT HISTORY: past conversations, findable and tidy
 *
 *   grouped    Pinned, Today, Yesterday, Previous 7 days,
 *              Previous 30 days, then by month
 *   new        a fresh chat shimmers "New chat" until its title
 *              is generated, then the title types itself in
 *   search     filters as you type and marks the match; the rows
 *              that stay glide up to close the gaps
 *   pin        the row glides into Pinned (and back); the pin
 *              icon trades places with unpin through a blur
 *   rename     the row turns into a field in place
 *   delete     the row's text gives way to "Chat deleted · Undo";
 *              it is only deleted once the undo window passes,
 *              then folds away
 *
 * Rows are buttons; arrow keys move between them.
 * ───────────────────────────────────────────────────────── */

export type ChatSummaryKind = "chat" | "analyse" | "todos" | "extract";
export type ChatSummaryStatus =
  "queued" | "running" | "completed" | "failed" | "cancelled" | "expired";
/** Only entries left in mid or not checked carry a marker; settled rows stay quiet. */
export type ChatAttention = "running" | "unchecked" | "failed" | "cancelled" | "expired";

export interface ChatSummary {
  id: string;
  /** Empty while the title is being generated. */
  title?: string;
  updatedAt: number | Date;
  pinned?: boolean;
  /** True while the title is being generated. */
  generating?: boolean;
  /** Message text supplied by the parent for body search; never persisted here. */
  messages?: Array<{ content: string }>;
  /** Which Ask surface produced this entry: a chat or a saved/active tool run. */
  kind?: ChatSummaryKind;
  /** Run state; saved tool entries keep their settled status. */
  status?: ChatSummaryStatus;
  /**
   * Stale/attention marker for incomplete work only: running, a result that
   * has not been checked yet, a failed run, or a cancelled run. Omit for
   * ordinary completed/checked entries so their row shows no dot.
   */
  attention?: ChatAttention | null;
  /** A live/resumable background run: selecting resumes it and management stays closed. */
  live?: boolean;
}

const HISTORY_KIND_ICON = {
  chat: "chat",
  analyse: "chartLine",
  todos: "listChecks",
  extract: "quant",
} as const;

const HISTORY_KIND_LABEL: Record<ChatSummaryKind, string> = {
  chat: "Chat",
  analyse: "Analyse Mocks",
  todos: "Plan Todo",
  extract: "Add Mock",
};

const HISTORY_KIND_TONE: Record<ChatSummaryKind, string> = {
  chat: "text-muted-foreground/80 group-hover/row:bg-primary/10 group-hover/row:text-primary group-focus-within/row:bg-primary/10 group-focus-within/row:text-primary",
  analyse: "bg-chart-2/10 text-chart-2",
  todos: "bg-success/10 text-success",
  extract: "bg-warning/10 text-warning",
};

const HISTORY_STATUS_LABEL: Record<ChatSummaryStatus, string> = {
  queued: "Queued",
  running: "Running",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  expired: "Expired",
};

const ATTENTION_DOT: Record<ChatAttention, string> = {
  running: "bg-primary animate-pulse motion-reduce:animate-none",
  unchecked: "bg-warning",
  failed: "bg-destructive",
  cancelled: "bg-warning",
  expired: "bg-muted-foreground/50",
};

const ATTENTION_LABEL: Record<ChatAttention, string> = {
  running: "In progress",
  unchecked: "Not checked yet",
  failed: "Failed — needs attention",
  cancelled: "Cancelled before finishing",
  expired: "Expired",
};

function historyKindNote(chat: ChatSummary): string {
  const kind = chat.kind ?? "chat";
  const parts: string[] = [];
  if (kind !== "chat") parts.push(HISTORY_KIND_LABEL[kind]);
  const attention = chat.attention ?? null;
  if (attention) parts.push(ATTENTION_LABEL[attention]);
  else if (chat.status && chat.status !== "completed")
    parts.push(HISTORY_STATUS_LABEL[chat.status]);
  return parts.join(", ");
}

/** Match the conversation-search policy without coupling this view to storage. */
export function chatMatchesQuery(chat: ChatSummary, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  if ((chat.title ?? "").toLowerCase().includes(needle)) return true;
  return chat.messages?.some((message) => message.content.toLowerCase().includes(needle)) ?? false;
}

export interface ChatHistoryProps extends Omit<React.HTMLAttributes<HTMLElement>, "onSelect"> {
  chats: ChatSummary[];
  activeId?: string;
  onSelect: (id: string) => void;
  onNew?: () => void;
  onRename?: (id: string, title: string) => void;
  /** Called once the undo window has passed. */
  onDelete?: (id: string) => void;
  onPin?: (id: string, pinned: boolean) => void;
  /** How long Undo is offered after deleting (ms). */
  undoWindow?: number;
  searchable?: boolean;
  defaultQuery?: string;
  /** A persistent desktop rail has room for a full new-chat control and excerpts. */
  presentation?: "sheet" | "rail";
}

const EASE = "cubic-bezier(0.23,1,0.32,1)";
const MORPH = "cubic-bezier(0.16,1,0.3,1)";
const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";
/** The one tonal surface the sidebar uses for a selected row. */
const ROW_ACTIVE = "bg-[color-mix(in_oklab,var(--primary)_12%,var(--sidebar))]";
const ROW_HOVER =
  "hover:bg-[color-mix(in_oklab,var(--primary)_6%,var(--sidebar))] focus-within:bg-[color-mix(in_oklab,var(--primary)_6%,var(--sidebar))]";
/** A quiet trailing button that only shows itself when its row is in play. */
const ROW_ACTION = `relative grid size-6 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground transition-colors hover:bg-background hover:text-foreground aria-expanded:bg-background aria-expanded:text-foreground [@media(pointer:coarse)]:before:absolute [@media(pointer:coarse)]:before:inset-x-0 [@media(pointer:coarse)]:before:top-1/2 [@media(pointer:coarse)]:before:h-11 [@media(pointer:coarse)]:before:-translate-y-1/2 [@media(pointer:coarse)]:before:content-[''] ${FOCUS}`;
const SHIMMER =
  "bg-[linear-gradient(90deg,color-mix(in_oklab,var(--muted-foreground)_55%,transparent)_35%,var(--foreground)_50%,color-mix(in_oklab,var(--muted-foreground)_55%,transparent)_65%)] bg-[length:200%_100%] bg-clip-text text-transparent animate-[ui-shimmer_1.4s_linear_infinite] motion-reduce:animate-none motion-reduce:bg-none motion-reduce:text-foreground/70";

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

/** Icons trade places through a blur: the old one shrinks away as the new one grows in. */
const swap = (on: boolean, reduced: boolean): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  transform: on ? "none" : "scale(0.6)",
  filter: on ? "none" : "blur(3px)",
  transition: reduced
    ? "none"
    : `opacity 260ms ${MORPH}, transform 380ms ${MORPH}, filter 260ms ${MORPH}`,
});

/** One layer of a row: it fades in through a blur when it becomes the row, and out when it stops being it. */
const layer = (on: boolean, reduced: boolean): React.CSSProperties => ({
  opacity: on ? 1 : 0,
  filter: on ? "none" : "blur(4px)",
  transition: reduced
    ? "none"
    : on
      ? `opacity 280ms ${MORPH} 60ms, filter 280ms ${MORPH} 60ms`
      : "opacity 140ms ease-out, filter 140ms ease-out",
});

/** Rows that weren't in the list before rise in; rows that were (even if they moved group) don't replay it. */
function Arrive({
  id,
  isFresh,
  reduced,
  children,
}: {
  id: string;
  isFresh: (id: string) => boolean;
  reduced: boolean;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const el = ref.current;
    if (!el || reduced) return;
    if (!isFresh(id)) return;
    const a = el.animate(
      [
        { opacity: 0, transform: "translateY(4px)" },
        { opacity: 1, transform: "none" },
      ],
      { duration: 280, easing: "cubic-bezier(0.23,1,0.32,1)", fill: "backwards" },
    );
    return () => a.cancel();
  }, [id, isFresh, reduced]);
  return <div ref={ref}>{children}</div>;
}

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

function bucket(date: Date, today: number) {
  const days = Math.round((today - startOfDay(date)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 7) return "Previous 7 days";
  if (days < 30) return "Previous 30 days";
  return date.toLocaleDateString("en-US", {
    month: "long",
    year: new Date(today).getFullYear() === date.getFullYear() ? undefined : "numeric",
  });
}

function Mark({ text, query }: { text: string; query: string }) {
  const i = query ? text.toLowerCase().indexOf(query.toLowerCase()) : -1;
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="text-highlight">{text.slice(i, i + query.length)}</mark>
      {text.slice(i + query.length)}
    </>
  );
}

/** Types a freshly generated title in, once; titles that were already there just show. */
function useArrivingTitle(title: string | undefined, generating: boolean, reduced: boolean) {
  const [shown, setShown] = React.useState(title ?? "");
  const waited = React.useRef(generating || !title);
  React.useEffect(() => {
    if (generating || !title) {
      waited.current = true;
      return;
    }
    if (!waited.current || reduced) {
      setShown(title);
      return;
    }
    waited.current = false;
    let i = 0;
    let frame = 0;
    const step = () => {
      i = Math.min(title.length, i + 1);
      setShown(title.slice(0, i));
      if (i < title.length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [title, generating, reduced]);
  return shown;
}

function Row({
  chat,
  active,
  query,
  reduced,
  deleted,
  onSelect,
  onRename,
  onPin,
  onDelete,
  onUndo,
  showExcerpt = false,
}: {
  chat: ChatSummary;
  active: boolean;
  query: string;
  reduced: boolean;
  deleted: boolean;
  onSelect: () => void;
  onRename?: (title: string) => void;
  onPin?: () => void;
  onDelete?: () => void;
  onUndo: () => void;
  showExcerpt?: boolean;
}) {
  const generating = Boolean(chat.generating || !chat.title);
  const title = useArrivingTitle(chat.title, generating, reduced);
  const kind = chat.kind ?? "chat";
  const attention = chat.attention ?? null;
  const kindNote = historyKindNote(chat);
  const excerpt = chat.messages
    ?.at(-1)
    ?.content.replace(/\s+/g, " ")
    .replace(/[#>*_`~-]/g, "")
    .trim()
    .slice(0, 96);
  const [renaming, setRenaming] = React.useState(false);
  const [draft, setDraft] = React.useState("");
  const fieldRef = React.useRef<HTMLInputElement>(null);
  const rowRef = React.useRef<HTMLButtonElement>(null);
  const rowContentRef = React.useRef<HTMLDivElement>(null);
  const deletedContentRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!renaming) return;
    fieldRef.current?.focus();
    fieldRef.current?.select();
  }, [renaming]);

  // Premium right-to-left dissolve animation when deleting a chat
  React.useLayoutEffect(() => {
    if (!deleted || reduced) return;
    const textEl = rowContentRef.current;
    if (textEl) {
      textEl.animate(
        [
          {
            opacity: 1,
            transform: "translateX(0)",
            clipPath: "inset(0 0% 0 0)",
            filter: "blur(0px)",
          },
          {
            opacity: 0.6,
            filter: "blur(1.5px)",
            offset: 0.4,
          },
          {
            opacity: 0,
            transform: "translateX(-10px)",
            clipPath: "inset(0 100% 0 0)",
            filter: "blur(4px)",
          },
        ],
        { duration: 300, easing: MORPH, fill: "forwards" },
      );
    }
    const delEl = deletedContentRef.current;
    if (delEl) {
      delEl.animate(
        [
          { opacity: 0, transform: "translateX(8px)", filter: "blur(3px)" },
          { opacity: 1, transform: "translateX(0)", filter: "blur(0px)" },
        ],
        { duration: 280, delay: 50, easing: MORPH, fill: "backwards" },
      );
    }
  }, [deleted, reduced]);

  const save = () => {
    const next = draft.trim();
    setRenaming(false);
    if (next && next !== chat.title) onRename?.(next);
    requestAnimationFrame(() => rowRef.current?.focus({ preventScroll: true }));
  };

  const mode = deleted ? "deleted" : renaming ? "renaming" : "row";

  // One surface: the row, its rename field and its "deleted" note are layers of the same box.
  const rowHeight = showExcerpt ? "min-h-11" : "min-h-8";

  // Row actions live behind one quiet trailing trigger, like the task rows.
  const actions: MenuEntry[] = [];
  // A live background run is resumed, not renamed or deleted; it becomes a
  // normal history entry once its result is saved.
  if (!chat.live) {
    if (onPin) {
      actions.push({
        id: "pin",
        label: chat.pinned ? "Unpin chat" : "Pin chat",
        icon: <Icon name={chat.pinned ? "pinOff" : "pin"} size={13} />,
        onSelect: onPin,
      });
    }
    if (onRename) {
      actions.push({
        id: "rename",
        label: "Rename chat",
        icon: <Icon name="edit" size={13} />,
        onSelect: () => {
          setDraft(chat.title ?? "");
          setRenaming(true);
        },
      });
    }
    if (onDelete) {
      if (actions.length) actions.push({ type: "separator" });
      actions.push({
        id: "delete",
        label: "Delete chat",
        icon: <Icon name="trash" size={13} />,
        destructive: true,
        onSelect: onDelete,
      });
    }
  }

  return (
    <div
      className={`group/row relative flex ${rowHeight} items-center rounded-[var(--radius-control)] transition-[background-color,color] duration-200 motion-reduce:transition-none ${
        mode !== "row" ? "" : active ? `${ROW_ACTIVE} text-primary` : ROW_HOVER
      }`}
    >
      <div
        ref={rowContentRef}
        inert={mode !== "row"}
        className={`flex ${rowHeight} min-w-0 flex-1 items-center pr-1`}
        style={layer(mode === "row", reduced)}
      >
        <IconDriveButton
          ref={rowRef}
          type="button"
          data-chat=""
          data-chat-id={chat.id}
          data-chat-kind={kind}
          data-chat-status={chat.status ?? undefined}
          data-chat-attention={attention ?? undefined}
          aria-current={active ? "page" : undefined}
          onClick={onSelect}
          className={`focus-ring cursor-pointer flex ${rowHeight} min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-control)] py-1 pl-1.5 pr-1 text-left text-ask text-foreground/85 transition-colors duration-200 motion-reduce:transition-none`}
        >
          {kindNote ? <span className="sr-only">{kindNote}. </span> : null}
          <span
            aria-hidden="true"
            className={`grid size-5 shrink-0 place-items-center rounded-md transition-[background-color,color,box-shadow] duration-200 motion-reduce:transition-none ${
              active
                ? "bg-primary text-primary-foreground shadow-[0_1px_2px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
                : HISTORY_KIND_TONE[kind]
            }`}
          >
            <Icon
              name={HISTORY_KIND_ICON[kind]}
              size={13}
              active={active || undefined}
              animateOnHover={false}
            />
          </span>
          <span className="block min-w-0 flex-1">
            <span
              className={`block truncate leading-5 ${active ? "font-semibold" : "font-medium"}`}
            >
              {generating ? (
                <span className={SHIMMER}>New chat</span>
              ) : (
                <Mark text={title} query={query} />
              )}
            </span>
            {showExcerpt && excerpt ? (
              <span className="mt-px block truncate text-ask font-normal leading-4 text-muted-foreground">
                {excerpt}
              </span>
            ) : null}
          </span>
          {attention ? (
            <span
              aria-hidden="true"
              data-history-attention={attention}
              className={`ml-auto size-1.5 shrink-0 rounded-full ${ATTENTION_DOT[attention]}`}
            />
          ) : null}
        </IconDriveButton>
        {!generating && actions.length > 0 && (
          <span className="pointer-events-none flex shrink-0 items-center opacity-0 transition-opacity duration-150 group-focus-within/row:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto group-hover/row:pointer-events-auto group-focus-within/row:pointer-events-auto">
            <DropdownMenu
              trigger={
                <IconDriveButton
                  type="button"
                  aria-label={`More actions for ${chat.title}`}
                  className={ROW_ACTION}
                >
                  <Icon name="more" size={14} />
                </IconDriveButton>
              }
              align="end"
              label={`Actions for ${chat.title}`}
              minWidth={168}
              items={actions}
            />
          </span>
        )}
      </div>

      {(onRename || renaming) && (
        <div
          inert={mode !== "renaming"}
          className="absolute inset-0 flex items-center gap-1.5 px-1"
          style={layer(mode === "renaming", reduced)}
        >
          <input
            ref={fieldRef}
            value={draft}
            aria-label="Chat title"
            tabIndex={mode === "renaming" ? 0 : -1}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => mode === "renaming" && save()}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return;
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              } else if (e.key === "Escape") {
                e.preventDefault();
                setDraft(chat.title ?? "");
                setRenaming(false);
                requestAnimationFrame(() => rowRef.current?.focus({ preventScroll: true }));
              }
            }}
            className="h-8 min-w-0 flex-1 rounded-[var(--radius-control)] border border-border bg-muted px-2.5 text-xs text-foreground outline-none transition-colors duration-150 focus:border-primary"
          />
          <IconDriveButton
            type="button"
            aria-label="Save title"
            tabIndex={mode === "renaming" ? 0 : -1}
            onMouseDown={(e) => {
              // Prevent input from blurring before save click fires
              e.preventDefault();
            }}
            onClick={save}
            className={`cursor-pointer flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border bg-muted text-muted-foreground transition-all duration-200 hover:border-primary/50 hover:bg-primary/10 hover:text-primary active:scale-95 [@media(pointer:coarse)]:size-11 ${FOCUS}`}
            style={swap(mode === "renaming", reduced)}
          >
            <Icon name="check" size={14} className="size-3.5" />
          </IconDriveButton>
        </div>
      )}

      <div
        ref={deletedContentRef}
        inert={mode !== "deleted"}
        className="absolute inset-0 flex items-center justify-between gap-2 px-2 text-ask text-muted-foreground"
        style={layer(mode === "deleted", reduced)}
      >
        <span role="status" className="truncate">
          {deleted ? "Chat deleted" : ""}
        </span>
        <button
          type="button"
          onClick={onUndo}
          className={`cursor-pointer rounded font-medium text-foreground underline decoration-border underline-offset-4 hover:decoration-foreground ${FOCUS}`}
        >
          Undo
        </button>
      </div>
    </div>
  );
}

export function ChatHistory({
  chats,
  activeId,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onPin,
  undoWindow = 5000,
  searchable = true,
  defaultQuery = "",
  presentation = "sheet",
  className = "",
  ...props
}: ChatHistoryProps) {
  const reduced = useReducedMotion();
  const [query, setQuery] = React.useState(defaultQuery);
  const [deleted, setDeleted] = React.useState<Set<string>>(() => new Set());
  const [gone, setGone] = React.useState<Set<string>>(() => new Set());
  const timers = React.useRef(new Map<string, number>());
  const listRef = React.useRef<HTMLDivElement>(null);
  const known = React.useRef(new Set<string>());
  const isFresh = React.useCallback((id: string) => {
    if (known.current.has(id)) return false;
    known.current.add(id);
    return true;
  }, []);
  const snapshot = React.useRef<{ at: number; tops: Map<string, number> } | null>(null);
  const [today, setToday] = React.useState(() => startOfDay(new Date()));

  // Just before a reorder (a pin, a search keystroke), note where every row is...
  const capture = () => {
    const tops = new Map<string, number>();
    listRef.current
      ?.querySelectorAll<HTMLElement>("[data-row]")
      .forEach((el) => tops.set(el.dataset.row ?? "", el.offsetTop));
    snapshot.current = { at: performance.now(), tops };
  };

  // ...then glide each row from there to its new place: into Pinned and back, or up as a search filters others out.
  React.useLayoutEffect(() => {
    const list = listRef.current;
    const before = snapshot.current;
    if (list)
      known.current = new Set(
        [...list.querySelectorAll<HTMLElement>("[data-row]")].map((el) => el.dataset.row ?? ""),
      );
    if (!list || !before) return;
    snapshot.current = null;
    if (reduced || performance.now() - before.at > 1000) return;
    list.querySelectorAll<HTMLElement>("[data-row]").forEach((el) => {
      const from = before.tops.get(el.dataset.row ?? "");
      if (from !== undefined && Math.abs(from - el.offsetTop) > 1) {
        el.animate([{ transform: `translateY(${from - el.offsetTop}px)` }, { transform: "none" }], {
          duration: 420,
          easing: MORPH,
        });
      }
    });
  });

  React.useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => window.clearTimeout(t));
  }, []);

  // Regroup at midnight.
  React.useEffect(() => {
    const timer = window.setTimeout(
      () => setToday(startOfDay(new Date())),
      today + DAY - Date.now() + 1000,
    );
    return () => window.clearTimeout(timer);
  }, [today]);

  const remove = (id: string) => {
    setDeleted((d) => new Set(d).add(id));
    timers.current.set(
      id,
      window.setTimeout(() => {
        timers.current.delete(id);
        setGone((g) => new Set(g).add(id));
        // Let the row fold away before the parent drops it.
        window.setTimeout(() => onDelete?.(id), reduced ? 0 : 360);
      }, undoWindow),
    );
  };

  const undo = (id: string) => {
    window.clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setDeleted((d) => {
      const next = new Set(d);
      next.delete(id);
      return next;
    });
  };

  const q = query.trim().toLowerCase();
  const visible = chats.filter((chat) => chatMatchesQuery(chat, query));
  const groups = new Map<string, ChatSummary[]>();
  for (const chat of [...visible].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))) {
    const name = chat.pinned ? "Pinned" : bucket(new Date(chat.updatedAt), today);
    groups.set(name, [...(groups.get(name) ?? []), chat]);
  }
  const ordered = [...groups.entries()].sort(([a], [b]) =>
    a === "Pinned" ? -1 : b === "Pinned" ? 1 : 0,
  );

  // Up and down move between chats.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    if (e.target instanceof HTMLInputElement && e.key === "ArrowUp") return;
    const rows = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>("[data-chat]") ?? [],
    );
    if (!rows.length) return;
    e.preventDefault();
    const i = rows.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      e.key === "ArrowDown" ? (i < 0 ? 0 : Math.min(rows.length - 1, i + 1)) : Math.max(0, i - 1);
    rows[next]?.focus();
  };

  return (
    <nav
      aria-label="Chat history"
      onKeyDown={onKeyDown}
      className={`flex min-h-0 flex-col ${className}`}
      {...props}
    >
      {onNew && presentation === "rail" ? (
        <IconDriveButton
          type="button"
          aria-label="New chat"
          onClick={onNew}
          className={`group/new mb-2 flex h-9 w-full shrink-0 cursor-pointer items-center gap-2 rounded-[var(--radius-control)] pl-1.5 pr-3 text-left text-xs font-semibold text-foreground shadow-[inset_0_0_0_1px_var(--sidebar-border)] transition-[background-color,box-shadow,transform] duration-200 hover:bg-accent hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_32%,transparent)] active:scale-[0.99] motion-reduce:transition-none [@media(pointer:coarse)]:h-11 ${FOCUS}`}
        >
          <span
            aria-hidden="true"
            className="grid size-5 shrink-0 place-items-center rounded-md bg-primary/10 text-primary transition-transform duration-200 group-hover/new:scale-105 motion-reduce:transition-none"
          >
            <Icon name="chatPlus" size={12} animateOnHover={false} />
          </span>
          <span className="min-w-0 flex-1 truncate">New conversation</span>
        </IconDriveButton>
      ) : null}

      {(searchable || (onNew && presentation !== "rail")) && (
        <div className="flex items-center gap-1.5 pb-2">
          {searchable && (
            <SearchInput
              shortcut={null}
              placeholder="Search chats"
              aria-label="Search chats"
              value={query}
              onValueChange={(next) => {
                capture();
                setQuery(next);
              }}
              onKeyDown={(e) => {
                if (e.key !== "Escape") return;
                e.preventDefault();
                capture();
                setQuery("");
              }}
              className="min-w-0 flex-1"
            />
          )}
          {onNew && presentation !== "rail" && (
            <IconDriveButton
              type="button"
              aria-label="New chat"
              onClick={onNew}
              className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-[var(--radius-control)] bg-primary text-primary-foreground shadow-[0_1px_2px_color-mix(in_oklab,var(--primary)_40%,transparent)] transition-[background-color,transform] duration-200 hover:bg-primary/90 active:scale-95 motion-reduce:transition-none [@media(pointer:coarse)]:size-11 ${FOCUS}`}
            >
              <Icon name="chatPlus" size={15} animateOnHover={false} />
            </IconDriveButton>
          )}
        </div>
      )}

      <div
        ref={listRef}
        className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain [scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]"
        data-scroll-area="chats"
      >
        {ordered.length === 0 && (
          <p role="status" className="px-3 py-6 text-center text-xs text-muted-foreground">
            {q ? `No chats match “${query.trim()}”` : "No chats yet"}
          </p>
        )}
        {ordered.map(([name, items]) => (
          <section key={name} aria-label={name} className="pb-1">
            <h3 className="px-2 pb-1 pt-2.5 text-xs font-medium text-muted-foreground/85">
              {name}
            </h3>
            <ul>
              {items.map((chat) => (
                <li
                  key={chat.id}
                  data-row={chat.id}
                  className="grid"
                  style={{
                    gridTemplateRows: gone.has(chat.id) ? "0fr" : "1fr",
                    opacity: gone.has(chat.id) ? 0 : 1,
                    transition: reduced
                      ? "none"
                      : `grid-template-rows 340ms ${EASE}, opacity 240ms ease-out`,
                  }}
                >
                  <div className="min-h-0 overflow-hidden px-1 py-px">
                    <Arrive id={chat.id} isFresh={isFresh} reduced={reduced}>
                      <Row
                        chat={chat}
                        active={chat.id === activeId}
                        query={q}
                        reduced={reduced}
                        deleted={deleted.has(chat.id)}
                        onSelect={() => onSelect(chat.id)}
                        onRename={onRename ? (title) => onRename(chat.id, title) : undefined}
                        onPin={
                          onPin
                            ? () => {
                                capture();
                                onPin(chat.id, !chat.pinned);
                              }
                            : undefined
                        }
                        onDelete={onDelete ? () => remove(chat.id) : undefined}
                        onUndo={() => undo(chat.id)}
                        showExcerpt={presentation === "rail"}
                      />
                    </Arrive>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
