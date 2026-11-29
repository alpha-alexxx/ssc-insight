"use client";
import { Sheet } from "@/components/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { DayLedger, type DayLedgerProps } from "./day-ledger";
import { longDate } from "@/lib/format";

/**
 * The day panel — the calendar's one day detail, opened by clicking any day
 * in the month grid, the week columns or the year heatmap, on **every**
 * breakpoint: a right-hand peek on desktop (the Google-Calendar gesture) and
 * the bottom sheet on phones. The body is the same DayLedger everywhere, so
 * the panel adds only the slide, the drag handle, the scroll region and the
 * safe-area padding.
 */
export function DayDrawer({
  open,
  onOpenChange,
  ...ledger
}: DayLedgerProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isMobile = useIsMobile();
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      side={isMobile ? "bottom" : "right"}
      width={430}
      title={<span className="sr-only">Schedule for {longDate(ledger.date)}</span>}
    >
      <DayLedger {...ledger} />
    </Sheet>
  );
}
