"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { useIsMobile } from "@/components/ui/hooks/use-mobile";
import { journalContentSchema } from "@/features/journal/core";
import { insertTemplate } from "./daily-tools";
import { JOURNAL_TEMPLATES } from "./journal-templates";
import { useJournal } from "./use-journal-workspace";

type JournalTemplate = (typeof JOURNAL_TEMPLATES)[number];

function TemplatePreview({ template, thoughts }: { template: JournalTemplate; thoughts: string }) {
  const insertion = insertTemplate(thoughts, template.body);
  const fits = journalContentSchema.shape.thoughts.safeParse(insertion.value).success;
  return (
    <div className="template-preview">
      <div>
        <h3>{template.name}</h3>
        <p>{template.description}</p>
      </div>
      <p className="template-preview-note">
        This is the text added to your page. Your existing writing stays where it is.
      </p>
      <pre aria-label={`${template.name} preview`}>{template.body}</pre>
      {!fits && <p role="alert">This page is too close to 20,000 characters for this template.</p>}
    </div>
  );
}

export function TemplateControl({ onApplied }: { onApplied: (cursor: number) => void }) {
  const { writing, locked } = useJournal();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const pendingCursor = useRef<number | null>(null);

  useEffect(() => {
    if (open || pendingCursor.current === null) return;
    let frame = 0;
    const deadline = performance.now() + 600;
    // Wait for the closing <dialog> to leave top-layer and finish its focus return
    // rather than relying on a fixed timeout.
    const waitForSheetClose = () => {
      if (document.querySelector("dialog[open]") && performance.now() < deadline) {
        frame = requestAnimationFrame(waitForSheetClose);
        return;
      }
      const cursor = pendingCursor.current;
      pendingCursor.current = null;
      if (cursor !== null) onApplied(cursor);
    };
    frame = requestAnimationFrame(waitForSheetClose);
    return () => cancelAnimationFrame(frame);
  }, [open, onApplied]);
  const selected =
    JOURNAL_TEMPLATES.find((template) => template.name === selectedName) ??
    (mobile ? undefined : JOURNAL_TEMPLATES[0]);
  const insertion = selected ? insertTemplate(writing.value.thoughts, selected.body) : null;
  const fits = insertion
    ? journalContentSchema.shape.thoughts.safeParse(insertion.value).success
    : false;
  const empty = !writing.value.thoughts.trim();

  const openSheet = (next: boolean) => {
    setSelectedName(next && !mobile ? JOURNAL_TEMPLATES[0].name : null);
    setOpen(next);
  };

  const apply = () => {
    if (!selected || !insertion || !fits || locked) return;
    writing.update({ thoughts: insertion.value });
    pendingCursor.current = insertion.cursor;
    setOpen(false);
  };

  const trigger = (
    <button className="journal-foot-action" type="button" disabled={locked}>
      <Icon name="layoutTemplate" size={15} />
      Templates
    </button>
  );

  return (
    <Sheet
      open={open}
      onOpenChange={openSheet}
      trigger={trigger}
      side={mobile ? "bottom" : "right"}
      width={mobile ? "100%" : 650}
      title="Templates"
      description="Add a starting structure without replacing what you have written."
      footer={
        <div className="journal-tool-actions">
          {mobile && selected && (
            <Button variant="ghost" onClick={() => setSelectedName(null)}>
              Back
            </Button>
          )}
          <span className="journal-tool-spacer" />
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button disabled={!selected || !insertion || !fits || locked} onClick={apply}>
            {empty ? "Use template" : "Append to page"}
          </Button>
        </div>
      }
    >
      <div className="journal-tool">
        <div className={mobile ? "template-stack" : "template-layout"}>
          {(!mobile || !selected) && (
            <div className="template-list" aria-label="Templates">
              {JOURNAL_TEMPLATES.map((template) => (
                <button
                  key={template.name}
                  type="button"
                  aria-pressed={selected?.name === template.name}
                  onClick={() => setSelectedName(template.name)}
                >
                  <span>
                    <b>{template.name}</b>
                    <small>{template.description}</small>
                  </span>
                  <Icon name="chevronRight" size={15} />
                </button>
              ))}
            </div>
          )}
          {selected && <TemplatePreview template={selected} thoughts={writing.value.thoughts} />}
        </div>
      </div>
    </Sheet>
  );
}
