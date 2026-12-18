import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { longDate, shortDate } from "@/platform/format";
import type { CapsuleSummary } from "@/features/journal/core";
import { Landscape } from "./journal-artwork";
import { useJournal } from "./use-journal-workspace";

/** Sealed letter card with opening-date and read state. */
function Envelope({ item, index }: { item: CapsuleSummary; index: number }) {
  const { today, busy, openLetter, books } = useJournal();
  const days = (Date.parse(item.opensOn) - Date.parse(today)) / 86400000;
  return (
    <article
      className={days > 0 ? "envelope sealed" : "envelope"}
      style={{ "--paint": books[index % books.length].color } as CSSProperties}
    >
      <div className="postage" aria-hidden="true">
        <Landscape index={index} />
        <svg viewBox="0 0 96 48">
          <g fill="none" stroke="currentColor">
            <circle cx="25" cy="24" r="20" />
            <circle cx="25" cy="24" r="16" />
            {[16, 21, 26, 31].map((height) => (
              <path key={height} d={"M 34 " + height + " q 10 -6 20 0 t 20 0 t 20 0"} />
            ))}
          </g>
        </svg>
      </div>
      <div className="address">
        <b>{item.title || "To my future self"}</b>
        <small>Written {longDate(item.date)}</small>
      </div>
      {days > 0 ? (
        <div className="release">
          <span>
            Opens {shortDate(item.opensOn)} {item.opensOn.slice(0, 4)}
          </span>
          <span>
            <Icon name="lock" size={14} />
            {days} {days === 1 ? "day" : "days"} left
          </span>
        </div>
      ) : (
        <Button
          variant={item.opened ? "ghost" : "secondary"}
          disabled={busy}
          onClick={() => void openLetter(item)}
        >
          {item.opened ? "Read again" : "Open letter"}
          <Icon name="arrowRight" size={16} />
        </Button>
      )}
    </article>
  );
}

/** Future-me letters grouped by ready, sealed, and previously opened. */
export function Letters() {
  const { capsules, today, show, letter } = useJournal();
  const items = capsules.data ?? [];
  const groups = [
    items.filter((item) => !item.opened && item.opensOn <= today),
    items.filter((item) => item.opensOn > today),
    items.filter((item) => item.opened && item.opensOn <= today),
  ];
  return (
    <div className="postbox">
      <div className="page-title">
        <h1>Letters</h1>
        <Button icon={<Icon name="plus" />} onClick={() => show("compose")}>
          {letter.title || letter.letter ? "Continue letter" : "Write a letter"}
        </Button>
      </div>
      {!items.length && (
        <p className="subtle">Write to your future self and choose a day to open your letter.</p>
      )}
      {groups.map(
        (group, index) =>
          group.length > 0 && (
            <section key={index}>
              <h2>
                {["Ready to open", "Sealed", "Opened"][index]} <small>{group.length}</small>
              </h2>
              <div className={index === 1 ? "mail-grid" : "stack"}>
                {group.map((item, position) => (
                  <Envelope key={item.id} item={item} index={index + position} />
                ))}
              </div>
            </section>
          ),
      )}
    </div>
  );
}
