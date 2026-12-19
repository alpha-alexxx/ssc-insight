"use client";

import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Sheet } from "@/components/ui/sheet";
import { StepperInput } from "@/components/ui/stepper-input";
import { useIsMobile } from "@/components/ui/hooks/use-mobile";
import { longDate } from "@/platform/format";
import {
  FACTORS,
  journalCheckinSchema,
  MOODS,
  type JournalCheckinContent,
} from "@/features/journal/core";
import { Face } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";

const ENERGY_OPTIONS = [
  { value: "unset", label: "Not set" },
  { value: "low", label: "Low" },
  { value: "steady", label: "Steady" },
  { value: "high", label: "High" },
];

const RATINGS = Array.from({ length: 11 }, (_, value) => value);

function SummaryStatus({
  state,
  retry,
  conflict,
}: {
  state: ReturnType<typeof useJournal>["daily"]["state"];
  retry: () => void;
  conflict: () => void;
}) {
  if (state.status === "saving") {
    return <p role="status">Saving check-in…</p>;
  }
  if (state.status === "error") {
    return (
      <div className="journal-save-state" role="alert">
        <span>Couldn’t save this check-in.</span>
        <Button size="sm" variant="ghost" onClick={retry}>
          Retry
        </Button>
      </div>
    );
  }
  if (state.status === "conflict") {
    return (
      <div className="journal-save-state" role="alert">
        <span>This check-in changed on another device.</span>
        <Button size="sm" variant="ghost" onClick={conflict}>
          Review conflict
        </Button>
      </div>
    );
  }
  return (
    <p role="status">
      {state.status === "saved" ? "Saved automatically" : "Changes will save automatically"}
    </p>
  );
}

export function DailyCheckinSheet() {
  const { daily, date, panel, show } = useJournal();
  const mobile = useIsMobile();
  const { mood, rating, sleep, energy, factors, gratitude } = daily.value;
  const chooseRating = (value: number) => {
    daily.update({ rating: value });
    requestAnimationFrame(() =>
      document.querySelector<HTMLButtonElement>(`.rating-grid [data-rating="${value}"]`)?.focus(),
    );
  };

  return (
    <Sheet
      open={panel === "checkin"}
      onOpenChange={(open) => {
        if (!open) show(null);
      }}
      side={mobile ? "bottom" : "right"}
      width={mobile ? "100%" : 470}
      title="Daily check-in"
      description={<span>{longDate(date)} · Shared across every notebook for this day</span>}
      footer={
        <div className="journal-sheet-footer">
          <SummaryStatus
            state={daily.state}
            retry={() => void daily.flush()}
            conflict={() => show("resolve")}
          />
          <Button variant="secondary" onClick={() => show(null)}>
            Close
          </Button>
        </div>
      }
    >
      <div className="journal-tool">
        <div className="checkin-sheet">
          <p className="checkin-lead">
            Capture how the day felt. Every field is optional, and you can return to this later.
          </p>

          <section aria-labelledby="checkin-mood-heading" className="checkin-group">
            <div className="checkin-heading">
              <div>
                <h3 id="checkin-mood-heading">How are you feeling?</h3>
                <p>Choose the best fit. A blank answer is okay.</p>
              </div>
              {mood && (
                <Button size="sm" variant="ghost" onClick={() => daily.update({ mood: null })}>
                  Clear
                </Button>
              )}
            </div>
            <div className="faces" role="radiogroup" aria-label="Mood">
              {MOODS.map((item) => (
                <label key={item.id}>
                  <input
                    className="sr-only"
                    type="radio"
                    name="journal-mood"
                    checked={mood === item.id}
                    onChange={() => daily.update({ mood: item.id })}
                  />
                  <Face mood={item.id} size={34} />
                  <small>{item.label}</small>
                </label>
              ))}
            </div>
          </section>

          <section aria-labelledby="checkin-day-heading" className="checkin-group">
            <h3 id="checkin-day-heading">How did the day go?</h3>
            <fieldset className="checkin-rating">
              <legend>Day rating, from 0 to 10</legend>
              <div className="rating-grid" role="radiogroup" aria-label="Day rating">
                {RATINGS.map((value) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={rating === value}
                    tabIndex={rating === value || (rating == null && value === 0) ? 0 : -1}
                    data-rating={value}
                    onClick={() => chooseRating(value)}
                    onKeyDown={(event) => {
                      const next = {
                        ArrowRight: (value + 1) % RATINGS.length,
                        ArrowUp: (value + 1) % RATINGS.length,
                        ArrowLeft: (value + RATINGS.length - 1) % RATINGS.length,
                        ArrowDown: (value + RATINGS.length - 1) % RATINGS.length,
                        Home: 0,
                        End: RATINGS.length - 1,
                      }[event.key];
                      if (next == null) return;
                      event.preventDefault();
                      chooseRating(next);
                    }}
                  >
                    {value}
                  </button>
                ))}
              </div>
            </fieldset>
            {rating != null && (
              <Button size="sm" variant="ghost" onClick={() => daily.update({ rating: null })}>
                Clear rating
              </Button>
            )}
          </section>

          <section aria-labelledby="checkin-body-heading" className="checkin-group">
            <h3 id="checkin-body-heading">Energy and sleep</h3>
            <div className="checkin-energy">
              <span>Energy</span>
              <SegmentedControl
                label="Energy"
                size="sm"
                value={energy ?? "unset"}
                onValueChange={(value) =>
                  daily.update({
                    energy: value === "unset" ? null : (value as JournalCheckinContent["energy"]),
                  })
                }
                options={ENERGY_OPTIONS}
              />
            </div>
            <div className="checkin-sleep">
              <div>
                <span>Sleep</span>
                <p>{sleep == null ? "Not set" : "Adjust in half-hour steps."}</p>
              </div>
              {sleep == null ? (
                <Button size="sm" variant="secondary" onClick={() => daily.update({ sleep: 7 })}>
                  Add sleep
                </Button>
              ) : (
                <div className="stepper-line">
                  <StepperInput
                    label="Hours slept"
                    value={sleep}
                    min={0}
                    max={24}
                    step={0.5}
                    unit="h"
                    size="sm"
                    format={{ maximumFractionDigits: 1 }}
                    onValueChange={(value) => daily.update({ sleep: value })}
                  />
                  <Button size="sm" variant="ghost" onClick={() => daily.update({ sleep: null })}>
                    Clear
                  </Button>
                </div>
              )}
            </div>
          </section>

          <section aria-labelledby="checkin-context-heading" className="checkin-group">
            <div className="checkin-heading">
              <div>
                <h3 id="checkin-context-heading">What shaped today?</h3>
                <p>Select anything that stands out.</p>
              </div>
              {factors.length > 0 && (
                <Button size="sm" variant="ghost" onClick={() => daily.update({ factors: [] })}>
                  Clear
                </Button>
              )}
            </div>
            <div className="chips" aria-label="What shaped today">
              {FACTORS.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={factors.includes(item)}
                  onClick={() =>
                    daily.update({
                      factors: factors.includes(item)
                        ? factors.filter((other) => other !== item)
                        : [...factors, item],
                    })
                  }
                >
                  {factors.includes(item) && <Icon name="check" size={13} />}
                  {item}
                </button>
              ))}
            </div>
            <Input
              label="One thing you appreciated"
              placeholder="Small, specific, or simply there…"
              value={gratitude}
              maxLength={journalCheckinSchema.shape.gratitude.maxLength ?? undefined}
              onChange={(event) => daily.update({ gratitude: event.target.value })}
              hint={`${gratitude.length} / ${journalCheckinSchema.shape.gratitude.maxLength ?? 140}`}
            />
          </section>
        </div>
      </div>
    </Sheet>
  );
}
