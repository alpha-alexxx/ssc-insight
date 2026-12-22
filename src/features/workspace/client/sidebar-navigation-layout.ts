export const SIDEBAR_NAVIGATION = {
  desktopRowHeight: "h-8",
  mobileRowHeight: "h-8",
  collapsedControl: "flex size-8 items-center justify-center p-0",
  mobileTouchTarget:
    "relative before:absolute before:top-1/2 before:right-0 before:left-0 before:h-11 before:-translate-y-1/2 before:content-['']",
  railSlot: "grid w-full place-items-center",
  railCell: "grid size-8 place-items-center",
  iconSlot: "grid size-3.5 shrink-0 place-items-center",
  expandedRow:
    "grid w-full grid-cols-[0.875rem_minmax(0,1fr)_auto] items-center gap-x-2 px-2 text-xs",
  expandedRowBorderInset: "pl-[calc(0.5rem_-_1px)] pr-[calc(0.5rem_-_1px)]",
  expandedNestedRow:
    "grid w-full grid-cols-[0.875rem_minmax(0,1fr)] items-center gap-x-2 px-related text-xs",
  primaryContents: "inline-flex min-w-0 items-center justify-center gap-2",
} as const;
