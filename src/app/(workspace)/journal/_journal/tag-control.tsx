"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { Popover } from "@/components/ui/popover";
import { Sheet } from "@/components/ui/sheet";
import { TagInput, type TagInputSuggestion, type TagInputTag } from "@/components/ui/tag-input";
import { useIsMobile } from "@/components/ui/hooks/use-mobile";
import {
  JOURNAL_TAG_COUNT,
  JOURNAL_TAG_LENGTH,
  journalContentSchema,
} from "@/features/journal/core";
import { STARTER_TAGS } from "./daily-tools";
import { useJournal } from "./use-journal-workspace";

const TAG_SUGGESTIONS: TagInputSuggestion[] = STARTER_TAGS.map((value) => ({ value }));
const TAG_LIMIT = JOURNAL_TAG_LENGTH;
const TAG_COUNT = JOURNAL_TAG_COUNT;

function TagsEditor({
  initial,
  locked,
  apply,
  cancel,
}: {
  initial: string[];
  locked: boolean;
  apply: (tags: string[]) => void;
  cancel: () => void;
}) {
  const [tags, setTags] = useState<TagInputTag[]>(initial.map((value) => ({ id: value, value })));
  const values = tags.map((tag) => tag.value);
  const valid = journalContentSchema.shape.tags.safeParse(values).success;
  const changed = JSON.stringify(values) !== JSON.stringify(initial);

  return (
    <div className="journal-tool tags-editor">
      <p>Add a few handles for finding this page later. Suggestions are optional.</p>
      <TagInput
        label="Entry tags"
        value={tags}
        onValueChange={setTags}
        suggestions={TAG_SUGGESTIONS}
        max={TAG_COUNT}
        limitMessage={`A page can have up to ${TAG_COUNT} tags.`}
        createLabel={(text) => `Add “${text}”`}
        validate={(value) =>
          value.length > TAG_LIMIT ? `Use ${TAG_LIMIT} characters or fewer.` : null
        }
        placeholder="Type a tag…"
        hint={`${values.length} of ${TAG_COUNT} used`}
        disabled={locked}
      />
      {!valid && (
        <p className="journal-tag-error" role="alert">
          Use up to {TAG_COUNT} different tags with no more than {TAG_LIMIT} characters each.
        </p>
      )}
      <div className="journal-tool-actions">
        <Button size="sm" variant="ghost" onClick={cancel}>
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={locked || !valid}
          onClick={() => {
            if (!changed) return cancel();
            apply(values);
          }}
        >
          {changed ? "Update tags" : "Close"}
        </Button>
      </div>
    </div>
  );
}

export function TagsControl() {
  const { writing, locked } = useJournal();
  const mobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);
  const tags = writing.value.tags ?? [];
  const visible = tags.slice(0, 2);
  const trigger = (
    <button
      className="journal-foot-action"
      type="button"
      disabled={locked}
      aria-label={tags.length ? `Edit tags: ${tags.join(", ")}` : "Add tags"}
    >
      <Icon name="plus" size={14} />
      {tags.length ? (
        <span className="journal-tag-label">
          {visible.map((tag) => `#${tag}`).join(" ")}
          {tags.length > visible.length ? ` +${tags.length - visible.length}` : ""}
        </span>
      ) : (
        "Tags"
      )}
    </button>
  );

  const changeOpen = (next: boolean) => {
    if (next) setSession((value) => value + 1);
    setOpen(next);
  };
  const editor = (close: () => void) => (
    <TagsEditor
      key={session}
      initial={tags}
      locked={locked}
      cancel={close}
      apply={(next) => {
        writing.update({ tags: next });
        close();
      }}
    />
  );

  if (mobile) {
    return (
      <Sheet
        open={open}
        onOpenChange={changeOpen}
        trigger={trigger}
        side="bottom"
        title="Entry tags"
        description="Find this page later without changing its words."
      >
        {(api) => editor(api.close)}
      </Sheet>
    );
  }

  return (
    <Popover
      trigger={trigger}
      open={open}
      onOpenChange={changeOpen}
      side="top"
      align="start"
      width={390}
      label="Entry tags"
      className="journal-tag-popover"
    >
      {(api) => editor(api.close)}
    </Popover>
  );
}
