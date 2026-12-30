"use client";

import * as React from "react";
import { Icon } from "@/components/ui/icon";
import { IconDriveButton } from "@/components/ui/icon-drive";
import { Popover } from "@/components/ui/popover";
import { TextMorph } from "@/components/ui/text-morph";
import { Tooltip } from "@/components/ui/tooltip";
import { cn } from "@/components/ui/class-names";
import {
  MOCK_ANALYSIS_WINDOWS,
  mockAnalysisWindowOption,
  type MockAnalysisWindow,
} from "@/features/ai/mock-analysis";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40";

/**
 * The Analyse Mocks data scope. It rides beside Send in the composer capsule,
 * and the tool corner can open the same controlled panel. Picking an option
 * commits the window for the next Send; it never starts generation or writes.
 */
export function AnalysisDataPicker({
  value,
  onValueChange,
  disabled = false,
  open: openProp,
  onOpenChange,
}: {
  value: MockAnalysisWindow;
  onValueChange: (value: MockAnalysisWindow) => void;
  disabled?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [localOpen, setLocalOpen] = React.useState(false);
  const controlled = openProp !== undefined && onOpenChange !== undefined;
  const open = controlled ? openProp : localOpen;
  const setOpen = (next: boolean) => {
    if (controlled) onOpenChange(next);
    else setLocalOpen(next);
  };
  const option = mockAnalysisWindowOption(value);
  const optionRefs = React.useRef<Array<HTMLButtonElement | null>>([]);
  const label = `Change data to analyse, ${option.label}`;

  const moveFocus = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const focusedIndex = optionRefs.current.findIndex(
      (element) => element === document.activeElement,
    );
    const currentIndex =
      focusedIndex >= 0
        ? focusedIndex
        : MOCK_ANALYSIS_WINDOWS.findIndex((item) => item.value === value);
    let nextIndex: number | null = null;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % MOCK_ANALYSIS_WINDOWS.length;
    } else if (event.key === "ArrowUp" || event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + MOCK_ANALYSIS_WINDOWS.length) % MOCK_ANALYSIS_WINDOWS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = MOCK_ANALYSIS_WINDOWS.length - 1;
    }
    if (nextIndex == null) return;
    event.preventDefault();
    optionRefs.current[nextIndex]?.focus();
  };

  return (
    <Tooltip content="Data to analyse">
      <Popover
        trigger={
          <IconDriveButton
            type="button"
            aria-label={label}
            title={`Data to analyse: ${option.label}`}
            disabled={disabled}
            className={cn(
              "relative flex h-7 min-w-0 max-w-37 cursor-pointer items-center justify-center gap-1 rounded-full pr-1 pl-2 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-45",
              "after:absolute after:inset-0 after:content-[''] pointer-coarse:after:-inset-2",
              FOCUS,
            )}
          >
            <Icon name="chartLine" size={12} className="size-3 shrink-0" />
            <span className="truncate text-xs font-medium tabular-nums text-foreground">
              <TextMorph>{option.label}</TextMorph>
            </span>
            <Icon
              name="chevronDown"
              size={12}
              className={cn("size-3 shrink-0 transition-transform", open && "rotate-180")}
            />
          </IconDriveButton>
        }
        open={open}
        onOpenChange={setOpen}
        side="bottom"
        align="end"
        width={336}
        label="Data to analyse"
      >
        {({ close }) => (
          <div className="px-0.5 py-0.5">
            <div className="flex items-start gap-2.5">
              <Icon name="sliders" size={18} className="mt-0.5 size-4.5 shrink-0 text-foreground" />
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-sm font-semibold text-foreground">
                  Data to analyse
                </h2>
                <p className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  Choose how much of your saved history this run reads.
                </p>
              </div>
            </div>
            <div
              role="radiogroup"
              aria-label="Data to analyse"
              className="mt-3 flex flex-col gap-1"
              onKeyDown={moveFocus}
            >
              {MOCK_ANALYSIS_WINDOWS.map((item, index) => {
                const selected = item.value === value;
                return (
                  <button
                    key={item.value}
                    ref={(element) => {
                      optionRefs.current[index] = element;
                    }}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    disabled={disabled}
                    onClick={() => {
                      onValueChange(item.value);
                      close();
                    }}
                    className={cn(
                      "flex w-full cursor-pointer items-start gap-2 rounded-[var(--radius-control)] px-2.5 py-2 text-left transition-colors",
                      selected
                        ? "bg-primary/[0.08] text-foreground"
                        : "text-foreground hover:bg-accent",
                      FOCUS,
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium leading-tight">{item.label}</span>
                      <span className="mt-1 block text-xs leading-5 text-muted-foreground">
                        {item.description}
                      </span>
                    </span>
                    <Icon
                      name="check"
                      size={14}
                      active={selected}
                      animateOnHover={false}
                      className={cn(
                        "mt-0.5 size-3.5 shrink-0",
                        selected ? "text-primary" : "text-transparent",
                      )}
                    />
                  </button>
                );
              })}
            </div>
            <p className="mt-3 border-t border-border pt-2.5 text-xs leading-5 text-muted-foreground">
              Active exam and tier only. Names, notes and IDs are never sent. Fewer than 20 tests
              still runs with a small-sample warning.
            </p>
          </div>
        )}
      </Popover>
    </Tooltip>
  );
}
