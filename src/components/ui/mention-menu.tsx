"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { cn } from "@/components/ui/class-names";
import { CommandIcon } from "@animateicons/react/lucide";

export interface MentionMenuOption {
  id: string;
  label: string;
  description?: string;
  icon?: React.ReactNode;
  disabled?: boolean;
}

interface MentionMenuSearch {
  label: string;
  value: string;
  emptyText: string;
  onValueChange: (value: string) => void;
  onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => void;
  /** The existing composer anchors the searchable portal; file mentions stay inline. */
  anchorRef: React.RefObject<HTMLElement | null>;
}

export interface MentionMenuProps {
  id: string;
  label: string;
  trigger: "/" | "@";
  query: string;
  options: readonly MentionMenuOption[];
  activeIndex: number;
  menuRef: React.RefObject<HTMLDivElement | null>;
  onActiveIndexChange: (index: number) => void;
  onSelect: (option: MentionMenuOption) => void;
  /** Tools only: file mentions retain their anchored, prompt-owned query. */
  search?: MentionMenuSearch;
  inputRef?: React.Ref<HTMLInputElement>;
  insideRefs?: readonly React.RefObject<HTMLElement | null>[];
  onDismiss?: (reason: "escape" | "outside" | "blur") => void;
}

export function MentionMenu({
  id,
  label,
  trigger,
  query,
  options,
  activeIndex,
  inputRef,
  menuRef,
  onActiveIndexChange,
  onSelect,
  search,
  insideRefs = [],
  onDismiss,
}: MentionMenuProps) {
  const dismissRef = React.useRef(onDismiss);
  const insideRef = React.useRef(insideRefs);
  React.useEffect(() => {
    dismissRef.current = onDismiss;
    insideRef.current = insideRefs;
  }, [insideRefs, onDismiss]);
  const searchable = search !== undefined;
  const listId = `${id}-options`;
  const [position, setPosition] = React.useState<React.CSSProperties>();

  React.useLayoutEffect(() => {
    if (!search || !menuRef.current) return;
    const anchor = search.anchorRef.current;
    const menu = menuRef.current;
    if (!anchor) return;
    const positionMenu = () => {
      if (!menuRef.current) return;
      const anchorRect = anchor.getBoundingClientRect();
      const menuRect = menuRef.current.getBoundingClientRect();
      setPosition({
        left: anchorRect.left,
        top: Math.max(8, anchorRect.top - menuRect.height - 8),
        width: Math.min(352, anchorRect.width - 12),
        maxHeight: Math.max(96, anchorRect.top - 16),
      });
    };
    positionMenu();
    const observer = new ResizeObserver(positionMenu);
    observer.observe(anchor);
    observer.observe(menu);
    window.addEventListener("resize", positionMenu);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", positionMenu);
    };
  }, [menuRef, options, search]);

  React.useEffect(() => {
    if (!searchable) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        menuRef.current?.contains(target) ||
        insideRef.current.some((ref) => ref.current?.contains(target))
      ) {
        return;
      }
      dismissRef.current?.("outside");
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [menuRef, searchable]);

  const menu = (
    <div
      ref={menuRef}
      id={id}
      role={searchable ? "dialog" : "listbox"}
      aria-label={label}
      aria-modal={searchable ? false : undefined}
      onBlur={(event) => {
        if (!searchable) return;
        const next = event.relatedTarget;
        if (
          next instanceof Node &&
          (event.currentTarget.contains(next) ||
            insideRef.current.some((ref) => ref.current?.contains(next)))
        )
          return;
        dismissRef.current?.("blur");
      }}
      style={searchable ? position : undefined}
      className={cn(
        "origin-bottom overflow-hidden rounded-[var(--radius-floating)] border border-border bg-popover text-popover-foreground shadow-[var(--elev-pop)] animate-[ui-pop-in_180ms_cubic-bezier(0.22,1,0.36,1)_both] motion-reduce:animate-none",
        searchable
          ? "fixed left-0 top-0 z-50"
          : "absolute bottom-[calc(100%+0.5rem)] left-3 z-50 w-[min(22rem,calc(100%-1.5rem))]",
      )}
    >
      {search ? (
        <div className="flex items-center gap-related border-b border-border px-grouped py-related">
          <CommandIcon size={15} aria-hidden="true" className="shrink-0 text-primary" />
          <input
            ref={inputRef}
            id={`${id}-search`}
            type="search"
            role="combobox"
            aria-label={search.label}
            aria-autocomplete="list"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={
              options[activeIndex] ? `${id}-${options[activeIndex].id}` : undefined
            }
            autoComplete="off"
            spellCheck={false}
            autoFocus
            placeholder="Filter by name, use, or keyword"
            value={search.value}
            onChange={(event) => search.onValueChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                event.stopPropagation();
                dismissRef.current?.("escape");
                return;
              }
              if (event.key === "Tab" && !event.nativeEvent.isComposing) {
                // Match the existing menu's return-focus behavior while
                // preserving normal Tab navigation. Independent blur keeps
                // the user's chosen external focus target.
                dismissRef.current?.("outside");
                return;
              }
              search.onKeyDown(event);
            }}
            className="min-h-8 min-w-0 flex-1 rounded-[var(--radius-control)] bg-background px-related text-sm text-foreground outline-none ring-1 ring-border/60 placeholder:text-xs placeholder:text-muted-foreground focus-visible:ring-ring/50 pointer-coarse:min-h-11 pointer-coarse:text-base [&::-webkit-search-cancel-button]:hidden"
          />
        </div>
      ) : (
        <div className="flex items-center gap-related border-b border-border px-grouped py-related">
          <CommandIcon size={15} aria-hidden="true" className="text-primary" />
          <span className="text-xs font-semibold text-foreground">
            {trigger === "/" ? "Tools" : "Attach"}
          </span>
          <kbd className="ml-auto rounded-[var(--radius-control)] bg-muted px-attached py-attached font-mono text-xs text-muted-foreground">
            {trigger}
            {query}
          </kbd>
        </div>
      )}
      <div
        id={searchable ? listId : undefined}
        role={searchable ? "listbox" : undefined}
        aria-label={searchable ? `${label} options` : undefined}
        className="flex flex-col p-attached"
      >
        {options.length === 0 && search ? (
          <p role="status" className="px-related py-3 text-xs text-muted-foreground">
            {search.emptyText}
          </p>
        ) : null}
        {options.map((option, index) => {
          const selected = index === activeIndex;
          return (
            <button
              key={option.id}
              id={`${id}-${option.id}`}
              type="button"
              role="option"
              aria-selected={selected}
              tabIndex={searchable ? -1 : undefined}
              disabled={option.disabled}
              onMouseEnter={() => !option.disabled && onActiveIndexChange(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSelect(option)}
              className={`flex min-h-10 items-start gap-related rounded-[var(--radius-control)] px-related py-related text-left pointer-coarse:min-h-11 ${
                option.disabled
                  ? "cursor-default opacity-45"
                  : selected
                    ? "bg-accent text-accent-foreground"
                    : "text-foreground hover:bg-accent/70"
              }`}
            >
              <span className="mt-0.5 grid size-4 shrink-0 place-items-center text-primary">
                {option.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[0.8125rem] font-semibold">{option.label}</span>
                {option.description ? (
                  <span className="mt-attached block text-xs leading-4 text-muted-foreground">
                    {option.description}
                  </span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return searchable && typeof document !== "undefined" ? createPortal(menu, document.body) : menu;
}
