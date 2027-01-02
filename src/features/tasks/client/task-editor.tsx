"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import DatePicker from "@/components/ui/date-picker";
import { PlainIcon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Select } from "@/components/ui/select";
import { Tabs } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { safeHttpUrlCore, linkHost } from "@/features/study-plan/view-model";
import type {
  Subtask,
  Task,
  TaskDraft,
  TaskGroup,
  TaskPriority,
  TaskStatus,
} from "@/features/tasks/client/types";

const PRIORITIES = [
  { value: "low", label: "Low", tone: "bg-muted-foreground" },
  { value: "normal", label: "Normal", tone: "bg-primary" },
  { value: "high", label: "High", tone: "bg-destructive" },
];
const STATUSES = [
  { value: "todo", label: "To do" },
  { value: "in_progress", label: "In progress" },
  { value: "completed", label: "Done" },
];

export type TaskEditorProps = {
  todo: Task;
  groups: TaskGroup[];
  busy?: boolean;
  error?: string;
  onSave: (draft: TaskDraft) => Promise<boolean>;
  onCreateGroup?: (name: string) => Promise<string | null>;
  onClose: () => void;
};

export function TaskEditor(props: TaskEditorProps) {
  const editing = Boolean(props.todo.id);
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !props.busy) props.onClose();
      }}
    >
      <DialogContent size="md">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit task" : "Create task"}</DialogTitle>
          <DialogDescription className="sr-only">
            Set the task details, then save your changes.
          </DialogDescription>
        </DialogHeader>
        <TaskEditorForm {...props} variant="dialog" />
      </DialogContent>
    </Dialog>
  );
}

/** Both overlay hosts use the same draft and save path. */
export function TaskEditorForm({
  todo,
  groups,
  busy = false,
  error = "",
  onSave,
  onCreateGroup,
  onClose,
  variant = "dialog",
}: TaskEditorProps & { variant?: "dialog" | "drawer" }) {
  const editing = Boolean(todo.id);
  const [title, setTitle] = useState(todo.title);
  const [date, setDate] = useState(todo.dueDate ?? "");
  const [priority, setPriority] = useState<TaskPriority>(
    (todo.priority as TaskPriority) || "normal",
  );
  const [status, setStatus] = useState<TaskStatus>((todo.status as TaskStatus) || "todo");
  const [groupId, setGroupId] = useState(todo.groupId ?? "");
  const [url, setUrl] = useState(todo.url ?? "");
  const [resourceLabel, setResourceLabel] = useState(todo.resourceLabel ?? "");
  const [notes, setNotes] = useState(todo.notes ?? "");
  const [subtasks, setSubtasks] = useState<Subtask[]>(todo.subtasks);
  const [newSubtask, setNewSubtask] = useState("");
  const [tab, setTab] = useState("notes");
  const [groupForm, setGroupForm] = useState<string | null>(null);
  const [groupBusy, setGroupBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dateValid, setDateValid] = useState(true);
  const [groupError, setGroupError] = useState("");
  const [localError, setLocalError] = useState("");
  const locked = busy || saving || groupBusy;
  const trimmedUrl = url.trim();
  const safeUrl = trimmedUrl && safeHttpUrlCore(trimmedUrl);
  const urlProblem =
    trimmedUrl && !safeUrl ? "Enter a full URL starting with https:// or http://." : "";
  const done = subtasks.filter((item) => item.completed).length;

  function addSubtask() {
    const value = newSubtask.trim();
    if (!value || locked) return;
    if (subtasks.length >= 100) {
      setLocalError("A task can have up to 100 subtasks.");
      return;
    }
    setSubtasks((current) => [
      ...current,
      { id: crypto.randomUUID(), title: value, completed: false },
    ]);
    setNewSubtask("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked) return;
    if (!title.trim()) {
      setLocalError("Give the task a title before saving.");
      return;
    }
    if (!date || !dateValid) {
      setLocalError("Choose a valid due date before saving.");
      requestAnimationFrame(() => document.getElementById("task-due-date")?.focus());
      return;
    }
    if (urlProblem) {
      setTab("resources");
      setLocalError("Check the resource link before saving.");
      return;
    }
    setLocalError("");
    setSaving(true);
    try {
      const saved = await onSave({
        title: title.trim(),
        dueDate: date,
        priority,
        notes,
        url: trimmedUrl,
        resourceLabel: trimmedUrl ? resourceLabel.trim() || null : null,
        groupId: groupId || null,
        subtasks: subtasks
          .map((item) => ({ ...item, title: item.title.trim() }))
          .filter((item) => item.title),
        ...(editing ? { status } : {}),
      });
      if (saved) onClose();
    } catch {
      setLocalError("Could not save the task. Your changes are still here.");
    } finally {
      setSaving(false);
    }
  }

  async function createGroup() {
    const name = groupForm?.trim();
    if (!onCreateGroup || !name || locked) return;
    setGroupBusy(true);
    setGroupError("");
    try {
      const id = await onCreateGroup(name);
      if (id) {
        setGroupId(id);
        setGroupForm(null);
      } else setGroupError("Could not create the group. Try again.");
    } catch {
      setGroupError("Could not create the group. Try again.");
    } finally {
      setGroupBusy(false);
    }
  }

  const checklist = (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="shrink-0 text-xs font-medium tabular-nums text-muted-foreground">
          {done} of {subtasks.length} done
        </span>
        <div
          role="progressbar"
          aria-label="Subtask progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, subtasks.length)}
          aria-valuenow={done}
          className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
        >
          <div
            className="h-full rounded-full bg-primary tonal-track"
            style={{ width: `${subtasks.length ? (done / subtasks.length) * 100 : 0}%` }}
          />
        </div>
      </div>
      {subtasks.length === 0 && (
        <p className="py-3 text-sm text-muted-foreground">Add the first step below.</p>
      )}
      <div className="divide-y divide-border/60">
        {subtasks.map((item, index) => (
          <div key={item.id} className="flex items-center gap-2 py-2 first:pt-0">
            <Checkbox
              size="sm"
              checked={item.completed}
              disabled={locked}
              aria-label={`Complete subtask ${index + 1}`}
              onCheckedChange={(checked) =>
                setSubtasks((current) =>
                  current.map((sub) => (sub.id === item.id ? { ...sub, completed: checked } : sub)),
                )
              }
            />
            <Input
              aria-label={`Subtask ${index + 1}`}
              value={item.title}
              maxLength={200}
              className="min-w-0 flex-1"
              inputClassName={item.completed ? "line-through text-muted-foreground" : ""}
              onChange={(event) =>
                setSubtasks((current) =>
                  current.map((sub) =>
                    sub.id === item.id ? { ...sub, title: event.target.value } : sub,
                  ),
                )
              }
            />
            <Button
              type="button"
              size="icon"
              variant="ghost"
              aria-label={`Remove subtask ${index + 1}`}
              onClick={() => setSubtasks((current) => current.filter((sub) => sub.id !== item.id))}
            >
              <PlainIcon name="close" size={14} />
            </Button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Input
          aria-label="New subtask"
          placeholder="Add a step…"
          value={newSubtask}
          maxLength={200}
          className="min-w-0 flex-1"
          onChange={(event) => setNewSubtask(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addSubtask();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!newSubtask.trim() || subtasks.length >= 100}
          onClick={addSubtask}
        >
          <PlainIcon name="plus" size={14} /> Add
        </Button>
      </div>
    </div>
  );

  const fields = (
    <fieldset disabled={locked} className="min-w-0 space-y-5">
      <legend className="sr-only">Task details</legend>
      <Input
        label="Task title"
        value={title}
        maxLength={200}
        required
        autoComplete="off"
        inputClassName="font-medium"
        placeholder="What do you want to work on?"
        onChange={(event) => {
          setTitle(event.target.value);
          setLocalError("");
        }}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DatePicker
          id="task-due-date"
          label="Due date"
          value={date || null}
          disabled={locked}
          onValidityChange={(valid) => {
            setDateValid(valid);
            if (valid) setLocalError("");
          }}
          onValueChange={(value) => {
            setDate(value ?? "");
            setLocalError("");
          }}
        />
        <div className="min-w-0">
          <p className="mb-1.5 px-3 text-[13px] font-medium">Priority</p>
          <SegmentedControl
            label="Priority"
            block
            value={priority}
            onValueChange={(value) => setPriority(value as TaskPriority)}
            options={PRIORITIES.map((item) => ({
              value: item.value,
              label: item.label,
              icon: <span aria-hidden="true" className={`size-1.5 rounded-full ${item.tone}`} />,
            }))}
          />
        </div>
      </div>
      <div className="flex items-end gap-2">
        <Select
          label="Group"
          value={groupId}
          onValueChange={setGroupId}
          disabled={locked}
          className="min-w-0 flex-1"
          options={[
            { value: "", label: "Ungrouped" },
            ...groups
              .filter((group) => group.id)
              .map((group) => ({ value: group.id, label: group.name })),
          ]}
        />
        {onCreateGroup && (
          <Button
            type="button"
            variant="ghost"
            disabled={locked}
            onClick={() => {
              setGroupForm("");
              setGroupError("");
            }}
          >
            <PlainIcon name="plus" size={14} /> New group
          </Button>
        )}
      </div>
      {groupForm !== null && (
        <div className="space-y-2 border-l-2 border-primary/30 pl-3">
          <Input
            label="New group name"
            value={groupForm}
            maxLength={80}
            autoFocus
            onChange={(event) => setGroupForm(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                void createGroup();
              }
            }}
          />
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => {
                setGroupForm(null);
                setGroupError("");
              }}
            >
              Cancel group
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={locked || !groupForm.trim()}
              onClick={() => void createGroup()}
            >
              Create group
            </Button>
          </div>
          {groupError && (
            <p role="alert" className="text-xs text-destructive">
              {groupError}
            </p>
          )}
        </div>
      )}
      {editing && (
        <SegmentedControl
          label="Status"
          block
          value={status}
          options={STATUSES}
          onValueChange={(value) => setStatus(value as TaskStatus)}
        />
      )}
      <div className="border-t border-border pt-4">
        <Tabs
          label="Task supporting details"
          variant="pills"
          value={tab}
          onValueChange={setTab}
          className="[&_[role=tablist]]:bg-primary/5 [&_[role=tab][aria-selected=true]]:text-primary [&_[role=tab]]:min-h-10"
          items={[
            {
              value: "notes",
              label: "Notes",
              icon: <PlainIcon name="fileText" size={14} />,
              content: (
                <Textarea
                  label="Notes"
                  value={notes}
                  maxLength={2000}
                  minRows={4}
                  maxRows={8}
                  placeholder="Keep your instructions and reminders here…"
                  onChange={(event) => setNotes(event.target.value)}
                />
              ),
            },
            {
              value: "subtasks",
              label: "Subtasks",
              icon: <PlainIcon name="check" size={14} />,
              count: subtasks.length,
              content: checklist,
            },
            {
              value: "resources",
              label: "Resources",
              icon: <PlainIcon name="link" size={14} />,
              content: (
                <div className="space-y-4">
                  <Input
                    label="Study link"
                    type="url"
                    value={url}
                    maxLength={2048}
                    placeholder="https://…"
                    error={urlProblem}
                    aria-invalid={Boolean(urlProblem)}
                    onChange={(event) => {
                      setUrl(event.target.value);
                      setLocalError("");
                    }}
                  />
                  <Input
                    label="Resource name (optional)"
                    value={resourceLabel}
                    maxLength={120}
                    placeholder="e.g. Algebra practice set"
                    onChange={(event) => setResourceLabel(event.target.value)}
                  />
                  {safeUrl && (
                    <a
                      href={trimmedUrl}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="flex min-w-0 items-center gap-3 rounded-lg bg-primary/5 p-3 text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <PlainIcon name="link" size={18} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">
                          {resourceLabel.trim() || "Open resource"}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">
                          {linkHost(trimmedUrl)}
                        </span>
                      </span>
                    </a>
                  )}
                </div>
              ),
            },
          ]}
        />
      </div>
    </fieldset>
  );
  const actions = (
    <>
      <Button type="button" variant="ghost" disabled={locked} onClick={onClose}>
        Cancel
      </Button>
      <Button type="submit" disabled={locked}>
        {busy || saving ? "Saving…" : editing ? "Save changes" : "Create task"}
      </Button>
    </>
  );
  const body = (
    <div className="space-y-5">
      {fields}
      {(localError || error) && (
        <p role="alert" className="text-sm text-destructive">
          {localError || error}
        </p>
      )}
    </div>
  );

  return (
    <form
      noValidate
      aria-busy={locked}
      onSubmit={save}
      className={
        variant === "dialog" ? "flex min-h-0 flex-1 flex-col" : "flex min-w-0 flex-col gap-5"
      }
    >
      {variant === "dialog" ? (
        <>
          <DialogBody className="no-scrollbar">{body}</DialogBody>
          <DialogFooter>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto">{actions}</div>
          </DialogFooter>
        </>
      ) : (
        <>
          {body}
          <div className="sticky bottom-0 grid grid-cols-2 gap-2 border-t border-border bg-background py-3 sm:flex sm:justify-end">
            {actions}
          </div>
        </>
      )}
    </form>
  );
}
