"use client";
import { Button } from "@/components/button";
import { PlainIcon } from "@/components/icon";
import { AttemptRecordCard } from "@/components/attempt-outcome-card";
import { MasonryGrid } from "@/components/shared/masonry-grid";
import type { Attempt } from "@/lib/domain";

/**
 * The day's logged attempts.
 *
 * These are the one thing on this page with genuinely variable height — a
 * mock with a percentile and a 390-mark paper is far taller than a 20-mark
 * topic test — so they are the surface where the masonry grid earns its
 * place. Same component, same density and same reading order as /history and
 * /compare, so a result card looks like a result card everywhere.
 */
export function AttemptsBand({
  attempts,
  onOpen,
  onAdd,
}: {
  attempts: Attempt[];
  onOpen: (attempt: Attempt) => void;
  onAdd: () => void;
}) {
  return (
    <section aria-label="Logged attempts" className="min-w-0">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-serif text-[1.0625rem] leading-tight text-foreground">
            Logged attempts
          </h2>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Tracker results whose attempt date is this day.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={onAdd}>
          <PlainIcon name="plus" size={12} /> Add
        </Button>
      </div>
      {attempts.length ? (
        <MasonryGrid
          ariaLabel="Logged attempts for this day"
          minColumnWidthRem={19}
          gapRem={0.75}
        >
          {attempts.map((attempt) => (
            <AttemptRecordCard
              key={attempt.id}
              attempt={attempt}
              onOpen={onOpen}
            />
          ))}
        </MasonryGrid>
      ) : (
        <div className="flex items-start gap-3 rounded-xl border border-dashed border-border px-4 py-4">
          <PlainIcon
            name="file"
            size={17}
            className="mt-0.5 shrink-0 text-muted-foreground"
          />
          <p className="text-[12px] leading-relaxed text-muted-foreground">
            Nothing logged for this date yet. Log a mock to record how it went
            — the plan itself never moves.
          </p>
        </div>
      )}
    </section>
  );
}

export default AttemptsBand;
