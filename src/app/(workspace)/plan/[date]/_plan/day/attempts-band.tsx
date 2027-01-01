"use client";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { AttemptRecordCard } from "@/features/attempts/client/attempt-outcome-card";
import { MasonryGrid } from "@/components/ui/masonry-grid";
import type { Attempt } from "@/features/attempts/domain";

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
        <h2 className="min-w-0 font-serif text-[1.0625rem] leading-tight text-foreground">
          Logged attempts
        </h2>
        <Button variant="outline" size="sm" onClick={onAdd}>
          <PlainIcon name="plus" size={12} /> Add
        </Button>
      </div>
      {attempts.length ? (
        <MasonryGrid ariaLabel="Logged attempts for this day" minColumnWidthRem={19} gapRem={0.75}>
          {attempts.map((attempt) => (
            <AttemptRecordCard key={attempt.id} attempt={attempt} onOpen={onOpen} />
          ))}
        </MasonryGrid>
      ) : (
        <p className="border-t border-border pt-2 text-[12px] text-muted-foreground">
          Nothing logged for this date yet.
        </p>
      )}
    </section>
  );
}

export default AttemptsBand;
