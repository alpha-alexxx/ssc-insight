"use client";
import { Sheet } from "@/components/ui/sheet";
import { useIsMobile } from "@/components/ui/hooks/use-mobile";
import { DayLedger, type DayLedgerProps } from "./day-ledger";
import { longDate } from "@/platform/format";

/**
 * The day panel — the calendar's one day detail, opened by clicking any day
 * in the month grid, the week columns or the year heatmap, on **every**
 * breakpoint: a right-hand peek on desktop (the Google-Calendar gesture) and
 * the bottom sheet on phones.
 *
 * The Sheet runs **headerless**: no built-in header row — the ledger's own
 * margin header is the drawer's header, with the ✕ floating over its
 * top-right band, and everything below is plain drawer content (full-bleed:
 * the ledger's gutters structure the panel, so the default Sheet padding —
 * which would float the ledger as a card inside a card — is dropped; the
 * text baseline stays).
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
      headerless
      contentClassName="min-h-0 flex-1 overflow-y-auto overscroll-contain text-[13.5px] leading-relaxed text-foreground"
      title={<span className="sr-only">Schedule for {longDate(ledger.date)}</span>}
    >
      <DayLedger {...ledger} />
    </Sheet>
  );
}
