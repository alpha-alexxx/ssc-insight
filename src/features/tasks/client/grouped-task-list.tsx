"use client";

import * as React from "react";
import { PlainIcon } from "@/components/ui/icon";

export interface KanbanTask {
  id: string;
  title: string;
  group: string;
  /** Strikethrough treatment for finished work. */
  done?: boolean;
  /** Distinct selection treatment while bulk-select mode is on. */
  selected?: boolean;
  /** Leading control between the grip and the title (the status checkbox). */
  leading?: React.ReactNode;
  /** Small chips under the title (group pill, subtask bar, link host). */
  chips?: React.ReactNode;
  /** Right-aligned meta (due chip, priority flag). */
  meta?: React.ReactNode;
  /** Trailing row actions (the kebab); rendered after the meta. */
  actions?: React.ReactNode;
  /** Opening the task — wires the row click and makes the title a button. */
  onOpen?: () => void;
}

export interface KanbanGroup {
  id: string;
  label: string;
  color: string;
  limit?: number;
  done?: boolean;
}

export interface ListKanbanGroupedProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children" | "onChange"
> {
  groups?: KanbanGroup[];
  tasks?: KanbanTask[];
  defaultTasks?: KanbanTask[];
  onChange?: (tasks: KanbanTask[]) => void | boolean;
  accent?: string;
  defaultCollapsed?: string[];
}

const defaultGroups: KanbanGroup[] = [
  { id: "doing", label: "In progress", color: "var(--primary)", limit: 3 },
  { id: "next", label: "Up next", color: "var(--warning)" },
  { id: "done", label: "Done", color: "var(--success)", done: true },
];

const sample: KanbanTask[] = [];

/**
 * House adaptation of Hyperblur's grouped task list: the drag engine
 * (pointer grip, keyboard lift/move/drop with announcements, FLIP settle),
 * the collapsible groups, and the WIP meter are the registry's; the surfaces,
 * row anatomy, and every color are this repo's — token-only, no hardcoded
 * palette values, so all six themes and dark mode render identically.
 */
const css = `
.hb-wi7 {
  --hb-wi7-a: var(--primary);
  position: relative;
  width: 100%;
  box-sizing: border-box;
  color: var(--foreground);
  font-family: inherit;
  font-size: var(--type-md);
  display: flex;
  flex-direction: column;
  gap: 0.375rem;
  user-select: none;
  -webkit-user-select: none;
}
.hb-wi7 *, .hb-wi7 *::before, .hb-wi7 *::after { box-sizing: border-box; }
.hb-wi7-grp {
  border-top: var(--hairline-width) solid var(--border);
  background: transparent;
  overflow: hidden;
  transition: background 0.2s ease;
}
.hb-wi7-grp[data-target="true"] {
  background: color-mix(in srgb, var(--hb-wi7-g) 5%, transparent);
}
.hb-wi7-gh {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  width: 100%;
  min-height: 2.25rem;
  padding: 0 0.625rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  border-radius: inherit;
}
.hb-wi7-gh:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 0.125rem color-mix(in srgb, var(--ring) 60%, transparent);
}
.hb-wi7-gh > svg {
  color: var(--muted-foreground);
  transition: transform 0.3s cubic-bezier(0.34, 1.4, 0.64, 1);
}
.hb-wi7-grp[data-collapsed="true"] .hb-wi7-gh > svg { transform: rotate(-90deg); }
.hb-wi7-dot {
  width: 0.5rem;
  height: 0.5rem;
  border-radius: 50%;
  background: var(--hb-wi7-g);
  box-shadow: 0 0 0 0.1875rem color-mix(in srgb, var(--hb-wi7-g) 18%, transparent);
  flex: none;
}
.hb-wi7-gl { font-weight: 600; font-size: 0.78125rem; }
.hb-wi7-cnt {
  font-size: var(--type-xs);
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}
.hb-wi7-wip {
  margin-left: auto;
  font-size: var(--type-xs);
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
}
.hb-wi7-wip[data-over="true"] { color: var(--destructive); font-weight: 500; }
.hb-wi7-body {
  display: grid;
  grid-template-rows: 1fr;
  transition: grid-template-rows 0.35s cubic-bezier(0.65, 0, 0.25, 1);
}
.hb-wi7-grp[data-collapsed="true"] .hb-wi7-body { grid-template-rows: 0fr; }
.hb-wi7-bi { min-height: 0; overflow: hidden; }
.hb-wi7-list {
  margin: 0;
  padding: 0 0.375rem 0.25rem;
  list-style: none;
  display: flex;
  flex-direction: column;
  min-height: 0.5rem;
}
.hb-wi7-empty {
  margin: 0 0.625rem 0.5rem;
  min-height: 1.75rem;
  display: grid;
  place-items: center;
  font-size: var(--type-xs);
  color: var(--muted-foreground);
}
.hb-wi7-row {
  position: relative;
  display: grid;
  grid-template-columns: 1.125rem auto minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--space-2);
  padding: 0.4375rem 0.375rem 0.4375rem var(--space-1);
  border-radius: var(--radius-sm);
  background: transparent;
  border: 0;
  transition: background 0.18s ease, box-shadow 0.25s ease, opacity 0.2s ease;
}
.hb-wi7-row + .hb-wi7-row { box-shadow: inset 0 0.0625rem 0 var(--border); }
.hb-wi7-row[data-selected="true"] {
  background: color-mix(in oklab, var(--primary) 10%, var(--card));
  box-shadow: inset 0.125rem 0 0 var(--primary);
}
.hb-wi7-row:hover {
  background: color-mix(in oklab, var(--foreground) 3%, transparent);
}
.hb-wi7-row[data-done="true"] .hb-wi7-tt {
  color: var(--muted-foreground);
  text-decoration: line-through;
  text-decoration-color: color-mix(in oklab, var(--muted-foreground) 55%, transparent);
}
.hb-wi7-row[data-drag="true"] {
  z-index: 10;
  background: var(--card);
  box-shadow: 0 1.125rem 2.5rem color-mix(in srgb, var(--foreground) 18%, transparent),
    0 0 0 0.0625rem color-mix(in srgb, var(--hb-wi7-a) 30%, transparent);
  cursor: grabbing;
}
.hb-wi7-row[data-drag="true"] .hb-wi7-tx { transform: rotate(-0.5deg); }
.hb-wi7-row[data-lifted="true"] {
  box-shadow: inset 0 0 0 1px var(--hb-wi7-a), 0 0 0 0.1875rem color-mix(in srgb, var(--hb-wi7-a) 25%, transparent);
}
.hb-wi7-hd {
  display: grid;
  place-items: center;
  width: 1.125rem;
  height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--muted-foreground);
  cursor: grab;
  touch-action: none;
  transition: color 0.15s ease, background 0.15s ease;
}
.hb-wi7-row:hover .hb-wi7-hd { color: var(--foreground); }
.hb-wi7-hd:hover { background: var(--muted); color: var(--foreground); }
.hb-wi7-hd:focus-visible { outline: none; box-shadow: 0 0 0 0.125rem var(--ring); }
.hb-wi7-ld { display: grid; place-items: center; }
.hb-wi7-tx {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.1875rem;
  min-width: 0;
}
.hb-wi7-tt {
  display: block;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: left;
}
button.hb-wi7-tt { cursor: pointer; border-radius: var(--radius-sm); }
button.hb-wi7-tt:hover { text-decoration: underline; text-underline-offset: 0.1875rem; }
button.hb-wi7-tt:focus-visible { outline: none; box-shadow: 0 0 0 0.125rem var(--ring); }
.hb-wi7-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-1) 0.375rem;
  min-width: 0;
  font-size: var(--type-xs);
  color: var(--muted-foreground);
}
.hb-wi7-mt {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  font-size: var(--type-xs);
  color: var(--muted-foreground);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.hb-wi7-sr {
  position: absolute;
  width: 0.0625rem;
  height: 0.0625rem;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
.hb-wi7-hd { grid-column: 1; grid-row: 1; }
.hb-wi7-ld { grid-column: 2; grid-row: 1; }
.hb-wi7-tx { grid-column: 3; grid-row: 1; }
.hb-wi7-mt { grid-column: 4; grid-row: 1; }
@container (max-width: 21.25rem) {
  .hb-wi7-chips { display: none; }
}
@container (max-width: 28rem) {
  .hb-wi7-row { row-gap: var(--space-1); }
  .hb-wi7-hd { grid-row: 1; align-self: center; }
  .hb-wi7-mt {
    grid-column: 3 / -1;
    grid-row: 2;
    flex-wrap: wrap;
    white-space: normal;
  }
  .hb-wi7-tt {
    white-space: normal;
    overflow-wrap: anywhere;
  }
}
@media (prefers-reduced-motion: reduce) {
  .hb-wi7-body, .hb-wi7-gh > svg, .hb-wi7-row { transition: none; }
}
`;

const sameOrder = (a: KanbanTask[], b: KanbanTask[]) =>
  a.length === b.length &&
  a.every((task, index) => task.id === b[index]?.id && task.group === b[index]?.group);

export function ListKanbanGrouped({
  groups = defaultGroups,
  tasks,
  defaultTasks = sample,
  onChange,
  accent,
  defaultCollapsed = [],
  className,
  style,
  ...rest
}: ListKanbanGroupedProps) {
  const [inner, setInner] = React.useState(defaultTasks);
  const baseList = tasks ?? inner;
  const baseRef = React.useRef(baseList);
  React.useEffect(() => {
    baseRef.current = baseList;
  });
  /* Pointer and keyboard moves stay a local preview until the one drop. The
   * controlled list is never mutated mid-gesture, so Escape and pointercancel
   * restore without a write and a drop produces at most one mutation. */
  const [preview, setPreviewState] = React.useState<KanbanTask[] | null>(null);
  const previewRef = React.useRef<KanbanTask[] | null>(null);
  const setPreview = React.useCallback((next: KanbanTask[] | null) => {
    previewRef.current = next;
    setPreviewState(next);
  }, []);
  const list = preview ?? baseList;
  const [collapsed, setCollapsed] = React.useState<string[]>(defaultCollapsed);
  const [drag, setDragState] = React.useState<{
    id: string;
    dy: number;
    target: string;
  } | null>(null);
  const dragRef = React.useRef<{ id: string; dy: number; target: string } | null>(null);
  const setDrag = React.useCallback((next: { id: string; dy: number; target: string } | null) => {
    dragRef.current = next;
    setDragState(next);
  }, []);
  const [lifted, setLifted] = React.useState<string | null>(null);
  const [message, setMessage] = React.useState("");
  const rowRefs = React.useRef(new Map<string, HTMLLIElement>());
  const grpRefs = React.useRef(new Map<string, HTMLDivElement>());
  const tops = React.useRef(new Map<string, number>());
  const dragInfo = React.useRef<{
    id: string;
    startY: number;
    startTop: number;
  } | null>(null);
  const dragOrigin = React.useRef<KanbanTask[] | null>(null);
  const liftOrigin = React.useRef<KanbanTask[] | null>(null);
  const handleRefs = React.useRef(new Map<string, HTMLButtonElement>());

  const commitPreview = React.useCallback(
    (next: KanbanTask[]): boolean => {
      const result = onChange?.(next);
      if (tasks === undefined && result !== false) setInner(next);
      return result !== false;
    },
    [tasks, onChange],
  );

  const pageTop = (el: HTMLElement) => el.getBoundingClientRect().top + window.scrollY;

  React.useLayoutEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const next = new Map<string, number>();
    rowRefs.current.forEach((el, id) =>
      next.set(id, pageTop(el) - (drag?.id === id ? drag.dy : 0)),
    );
    if (!reduce) {
      rowRefs.current.forEach((el, id) => {
        if (drag?.id === id) return;
        const a = tops.current.get(id);
        const b = next.get(id);
        if (a === undefined || b === undefined || Math.abs(a - b) < 1) return;
        el.animate([{ transform: `translateY(${a - b}px)` }, { transform: "translateY(0)" }], {
          duration: 260,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        });
      });
    }
    tops.current = next;
  });

  const move = (id: string, group: string, index: number, source: KanbanTask[] = list) => {
    const item = source.find((t) => t.id === id);
    if (!item) return source;
    const rest = source.filter((t) => t.id !== id);
    const moved = { ...item, group };
    const inGroup = rest.filter((t) => t.group === group);
    const anchor = inGroup[index];
    let at = anchor ? rest.indexOf(anchor) : -1;
    if (at < 0) {
      const lastIn = inGroup[inGroup.length - 1];
      if (lastIn) at = rest.indexOf(lastIn) + 1;
      else {
        const gOrder = groups.map((g) => g.id);
        const gi = gOrder.indexOf(group);
        const after = rest.findIndex((t) => gOrder.indexOf(t.group) > gi);
        at = after < 0 ? rest.length : after;
      }
    }
    rest.splice(at, 0, moved);
    return rest;
  };

  const onPointerDown = (e: React.PointerEvent<HTMLButtonElement>, id: string) => {
    if (e.button !== 0) return;
    const row = rowRefs.current.get(id);
    if (!row) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const source = baseRef.current;
    dragOrigin.current = source;
    dragInfo.current = { id, startY: e.clientY, startTop: pageTop(row) };
    setPreview(source);
    const t = source.find((x) => x.id === id);
    setDrag({ id, dy: 0, target: t?.group ?? "" });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const info = dragInfo.current;
    const currentDrag = dragRef.current;
    if (!info || !currentDrag) return;
    const row = rowRefs.current.get(info.id);
    if (!row) return;
    const currentList = previewRef.current ?? baseRef.current;
    const naturalTop = pageTop(row) - currentDrag.dy;
    const pointerPage = e.clientY + window.scrollY;
    let target = currentDrag.target;
    let index = -1;
    grpRefs.current.forEach((el, gid) => {
      const r = el.getBoundingClientRect();
      if (e.clientY >= r.top && e.clientY <= r.bottom) target = gid;
    });
    if (!collapsed.includes(target)) {
      const members = currentList.filter((t) => t.group === target && t.id !== info.id);
      index = members.length;
      for (let k = 0; k < members.length; k++) {
        const el = rowRefs.current.get(members[k].id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        if (pointerPage < r.top + window.scrollY + r.height / 2) {
          index = k;
          break;
        }
      }
    } else index = currentList.filter((t) => t.group === target && t.id !== info.id).length;
    const current = currentList.filter((t) => t.group === target && t.id !== info.id);
    const item = currentList.find((t) => t.id === info.id);
    const currentIndex =
      item && item.group === target
        ? currentList.filter((t) => t.group === target).indexOf(item)
        : -1;
    if (item && (item.group !== target || currentIndex !== index) && index <= current.length) {
      setPreview(move(info.id, target, index, currentList));
    }
    const dy = info.startTop + (e.clientY - info.startY) - naturalTop;
    setDrag({ id: info.id, dy, target });
  };

  const finishDrag = React.useCallback(
    (cancelled: boolean) => {
      const info = dragInfo.current;
      dragInfo.current = null;
      const currentDrag = dragRef.current;
      const final = previewRef.current;
      const origin = dragOrigin.current;
      dragOrigin.current = null;
      let outcome: "cancelled" | "stayed" | "rejected" | "moved" = "stayed";
      if (info) {
        if (cancelled) outcome = "cancelled";
        else if (!final || !origin || sameOrder(final, origin)) outcome = "stayed";
        else outcome = commitPreview(final) ? "moved" : "rejected";
      }
      if (info) {
        const source = final ?? baseRef.current;
        const t = source.find((x) => x.id === info.id);
        const g = groups.find((x) => x.id === t?.group);
        if (outcome === "cancelled")
          setMessage(`${t?.title ?? "Task"} move cancelled. No changes saved.`);
        else if (outcome === "stayed") setMessage(`${t?.title ?? "Task"} stayed in place.`);
        else if (outcome === "rejected")
          setMessage(`${t?.title ?? "Task"} could not be moved there. No changes saved.`);
        else setMessage(`${t?.title ?? "Task"} dropped in ${g?.label ?? t?.group}.`);
        const row = rowRefs.current.get(info.id);
        if (
          !cancelled &&
          row &&
          currentDrag &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          row.animate(
            [{ transform: `translateY(${currentDrag.dy}px)` }, { transform: "translateY(0)" }],
            { duration: 240, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
          );
        }
      }
      setDrag(null);
      setPreview(null);
    },
    [commitPreview, groups, setDrag, setPreview],
  );

  const keyMove = (id: string, dir: number) => {
    const currentList = previewRef.current ?? baseRef.current;
    const t = currentList.find((x) => x.id === id);
    if (!t) return;
    const order = groups.map((g) => g.id).filter((g) => !collapsed.includes(g) || g === t.group);
    const members = currentList.filter((x) => x.group === t.group);
    const idx = members.indexOf(t);
    let group = t.group;
    let index = idx + dir;
    if (index < 0 || index >= members.length) {
      const gi = order.indexOf(t.group) + dir;
      if (gi < 0 || gi >= order.length) return;
      group = order[gi];
      index = dir > 0 ? 0 : currentList.filter((x) => x.group === group).length;
    }
    const next = move(id, group, index, currentList);
    setPreview(next);
    const g = groups.find((x) => x.id === group);
    const pos = next.filter((x) => x.group === group).findIndex((x) => x.id === id) + 1;
    setMessage(`${t.title}, ${g?.label ?? group}, position ${pos}. Not saved until you drop.`);
  };

  const onHandleKey = (e: React.KeyboardEvent, id: string) => {
    if (dragInfo.current && e.key === "Escape") {
      e.preventDefault();
      finishDrag(true);
      return;
    }
    const t = list.find((x) => x.id === id);
    if (!t) return;
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      if (lifted === id) {
        const final = previewRef.current;
        const origin = liftOrigin.current;
        const moved = Boolean(final && origin && !sameOrder(final, origin));
        const accepted = moved && final ? commitPreview(final) : false;
        setLifted(null);
        liftOrigin.current = null;
        setPreview(null);
        if (!moved) setMessage(`${t.title} stayed in place.`);
        else if (!accepted) setMessage(`${t.title} could not be moved there. No changes saved.`);
        else setMessage(`${t.title} dropped.`);
      } else {
        const source = baseRef.current;
        setLifted(id);
        liftOrigin.current = source;
        setPreview(source);
        setMessage(
          `${t.title} lifted. Use the arrow keys to move, Space to drop, Escape to cancel.`,
        );
      }
    } else if (lifted === id && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      keyMove(id, e.key === "ArrowDown" ? 1 : -1);
    } else if (lifted === id && e.key === "Escape") {
      e.preventDefault();
      liftOrigin.current = null;
      setLifted(null);
      setPreview(null);
      setMessage("Move cancelled. No changes saved.");
    }
  };

  return (
    <div
      {...rest}
      className={["hb-wi7", className].filter(Boolean).join(" ")}
      style={
        {
          ...style,
          ...(accent ? { ["--hb-wi7-a" as string]: accent } : {}),
          containerType: "inline-size",
        } as React.CSSProperties
      }
    >
      <style href="hb-list-kanban-grouped" precedence="default">
        {css}
      </style>
      {groups.map((g) => {
        const items = list.filter((t) => t.group === g.id);
        const isCollapsed = collapsed.includes(g.id);
        const over = g.limit !== undefined && items.length > g.limit;
        return (
          <div
            key={g.id}
            className="hb-wi7-grp"
            data-collapsed={isCollapsed}
            data-target={drag !== null && drag.target === g.id}
            style={{ ["--hb-wi7-g" as string]: g.color } as React.CSSProperties}
            ref={(el) => {
              if (el) grpRefs.current.set(g.id, el);
              else grpRefs.current.delete(g.id);
            }}
          >
            <button
              type="button"
              className="hb-wi7-gh"
              aria-expanded={!isCollapsed}
              onClick={() =>
                setCollapsed((c) => (c.includes(g.id) ? c.filter((x) => x !== g.id) : [...c, g.id]))
              }
            >
              <PlainIcon name="chevronDown" size={10} />
              <span className="hb-wi7-dot" />
              <span className="hb-wi7-gl">{g.label}</span>
              <span className="hb-wi7-cnt">{items.length}</span>
              {g.limit !== undefined ? (
                <span
                  className="hb-wi7-wip"
                  data-over={over}
                  title={`Work in progress limit ${g.limit}`}
                >
                  {over
                    ? `Over limit · ${items.length} of ${g.limit}`
                    : `${items.length} of ${g.limit}`}
                </span>
              ) : null}
            </button>
            <div className="hb-wi7-body">
              <div className="hb-wi7-bi" inert={isCollapsed}>
                {items.length ? (
                  <ul className="hb-wi7-list" aria-label={g.label}>
                    {items.map((t) => (
                      <li
                        key={t.id}
                        className="hb-wi7-row"
                        data-drag={drag?.id === t.id}
                        data-lifted={lifted === t.id}
                        data-done={g.done === true || t.done === true}
                        data-selected={t.selected === true}
                        onClick={t.onOpen}
                        ref={(el) => {
                          if (el) rowRefs.current.set(t.id, el);
                          else rowRefs.current.delete(t.id);
                        }}
                      >
                        <button
                          type="button"
                          className="hb-wi7-hd"
                          aria-label={`Reorder ${t.title}`}
                          aria-pressed={lifted === t.id}
                          onClick={(e) => e.stopPropagation()}
                          ref={(el) => {
                            if (el) handleRefs.current.set(t.id, el);
                            else handleRefs.current.delete(t.id);
                          }}
                          onPointerDown={(e) => onPointerDown(e, t.id)}
                          onPointerMove={onPointerMove}
                          onPointerUp={() => finishDrag(false)}
                          onPointerCancel={() => finishDrag(true)}
                          onKeyDown={(e) => onHandleKey(e, t.id)}
                          onBlur={() => {
                            if (lifted === t.id) {
                              setLifted(null);
                              liftOrigin.current = null;
                              setPreview(null);
                              setMessage("Move cancelled. No changes saved.");
                            }
                          }}
                        >
                          <PlainIcon name="moreVertical" size={14} />
                        </button>
                        {t.leading ? (
                          <span className="hb-wi7-ld" onClick={(e) => e.stopPropagation()}>
                            {t.leading}
                          </span>
                        ) : null}
                        <span className="hb-wi7-tx">
                          {t.onOpen ? (
                            <button
                              type="button"
                              className="hb-wi7-tt"
                              onClick={(e) => {
                                e.stopPropagation();
                                t.onOpen?.();
                              }}
                            >
                              {t.title}
                            </button>
                          ) : (
                            <span className="hb-wi7-tt">{t.title}</span>
                          )}
                          {t.chips ? <span className="hb-wi7-chips">{t.chips}</span> : null}
                        </span>
                        <span className="hb-wi7-mt">
                          {t.meta}
                          {t.actions ? (
                            <span onClick={(e) => e.stopPropagation()}>{t.actions}</span>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="hb-wi7-empty">Drop tasks here</div>
                )}
              </div>
            </div>
          </div>
        );
      })}
      <div className="hb-wi7-sr" aria-live="assertive">
        {message}
      </div>
    </div>
  );
}
