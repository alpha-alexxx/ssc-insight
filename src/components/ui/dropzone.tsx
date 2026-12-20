"use client";

import * as React from "react";

export type DropzoneStatus =
  "ready" | "queued" | "preparing" | "uploading" | "saving" | "done" | "error" | "cancelled";

export interface DropzoneFile {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: DropzoneStatus;
  error?: string;
}

export interface DropzoneRejection {
  name: string;
  reason: string;
}

export interface DropzoneHandle {
  browse(): void;
  add(files: File[]): void;
  clear(): void;
}

export interface DropzoneValidationOptions {
  accept?: string;
  maxSize?: number;
  maxFiles?: number;
  multiple?: boolean;
  existingFiles?: readonly File[];
  /** Existing controlled rows when their original File objects are not available. */
  existingCount?: number;
}

export interface DropzoneProps extends Omit<
  React.HTMLAttributes<HTMLDivElement>,
  "children" | "onDrop"
> {
  accept?: string;
  maxSize?: number;
  maxFiles?: number;
  multiple?: boolean;
  disabled?: boolean;
  title?: string;
  hint?: string;
  size?: "md" | "sm";
  className?: string;
  style?: React.CSSProperties;
  files?: DropzoneFile[];
  onFiles?: (files: File[]) => void;
  onFilesChange?: (files: File[]) => void;
  onRemove?: (row: DropzoneFile) => void;
  onRetry?: (row: DropzoneFile) => void;
  ref?: React.Ref<DropzoneHandle>;
  pickerOnly?: boolean;
  onDragStateChange?: (dragging: boolean) => void;
}

const DEFAULT_MAX_SIZE = 10 * 1024 * 1024;
const DEFAULT_MAX_FILES = 6;
const ACTIVE_STATUSES = new Set<DropzoneStatus>(["queued", "preparing", "uploading", "saving"]);
const TERMINAL_STATUSES = new Set<DropzoneStatus>(["done", "error", "cancelled"]);

const css = `
.hb-drz {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  width: 100%;
  color: var(--foreground);
  font-family: var(--font-sans, ui-sans-serif, system-ui, sans-serif);
  text-align: left;
}
.hb-drz *, .hb-drz *::before, .hb-drz *::after { box-sizing: border-box; }
.hb-drz-zone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.625rem;
  width: 100%;
  min-height: 9.25rem;
  padding: var(--space-6) var(--space-5);
  border: 0;
  border-radius: 1rem;
  background: var(--muted);
  color: inherit;
  font: inherit;
  text-align: center;
  cursor: pointer;
  outline: none;
  transition: background-color 0.2s ease, transform 0.2s ease;
}
.hb-drz[data-size="sm"] .hb-drz-zone {
  flex-direction: row;
  justify-content: flex-start;
  gap: var(--space-3);
  min-height: 0;
  padding: var(--space-3) 0.875rem;
  text-align: left;
}
.hb-drz-zone:hover { background: color-mix(in srgb, var(--muted) 88%, var(--foreground)); }
.hb-drz-zone[data-drag="true"] {
  background: color-mix(in srgb, var(--primary) 9%, var(--muted));
  transform: scale(1.01);
}
.hb-drz-zone:disabled { opacity: 0.58; cursor: not-allowed; }
.hb-drz-zone:focus-visible {
  outline: 0.125rem solid var(--primary);
  outline-offset: 0.1875rem;
}
.hb-drz-border {
  position: absolute;
  inset: 0.04688rem;
  width: calc(100% - 0.09375rem);
  height: calc(100% - 0.09375rem);
  overflow: visible;
  pointer-events: none;
}
.hb-drz-border rect {
  fill: none;
  stroke: var(--border);
  stroke-width: 1.5;
  stroke-dasharray: 6 6;
  transition: stroke 0.2s ease;
}
.hb-drz-zone:hover .hb-drz-border rect {
  stroke: color-mix(in srgb, var(--border) 70%, var(--foreground));
}
.hb-drz-zone[data-drag="true"] .hb-drz-border rect {
  stroke: var(--primary);
  animation: hb-drz-march 0.7s linear infinite;
}
.hb-drz-icon {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  border: var(--hairline-width) solid var(--border);
  border-radius: 0.75rem;
  background: var(--background);
  color: var(--muted-foreground);
  transition: color 0.2s ease, border-color 0.2s ease, transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
}
.hb-drz[data-size="sm"] .hb-drz-icon { width: 2.125rem; height: 2.125rem; border-radius: 0.625rem; }
.hb-drz-icon svg { width: 1.25rem; height: 1.25rem; }
.hb-drz-zone[data-drag="true"] .hb-drz-icon {
  border-color: var(--primary);
  color: var(--primary);
  transform: translateY(-0.1875rem);
}
.hb-drz-copy { min-width: 0; }
.hb-drz-title { margin: 0; color: var(--foreground); font-size: var(--type-base); font-weight: 500; line-height: 1.35; }
.hb-drz[data-size="sm"] .hb-drz-title { font-size: var(--type-md); }
.hb-drz-title u { color: var(--primary); text-decoration: none; }
.hb-drz-hint { margin: 0.125rem 0 0; color: var(--muted-foreground); font-size: var(--type-sm); line-height: 1.4; }
.hb-drz-errors {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}
.hb-drz-error {
  display: flex;
  align-items: flex-start;
  gap: 0.375rem;
  color: var(--destructive);
  font-size: var(--type-sm);
  line-height: 1.4;
  animation: hb-drz-rise 0.2s ease both;
}
.hb-drz-error svg { flex: none; width: 0.8125rem; height: 0.8125rem; margin-top: 0.0625rem; }
.hb-drz-list { display: flex; flex-direction: column; gap: 0.375rem; margin: 0; padding: 0; list-style: none; }
.hb-drz-file {
  display: grid;
  grid-template-columns: 1.875rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.625rem;
  padding: var(--space-2) var(--space-2) var(--space-2) 0.625rem;
  border: var(--hairline-width) solid var(--border);
  border-radius: 0.75rem;
  background: var(--muted);
  animation: hb-drz-rise 0.24s ease both;
}
.hb-drz-ext {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.875rem;
  height: 1.875rem;
  border-radius: 0.5rem;
  background: color-mix(in srgb, var(--primary) 14%, var(--background));
  color: var(--primary);
  font-family: var(--font-mono, ui-monospace, SFMono-Regular, Menlo, monospace);
  font-size: 0.5625rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.hb-drz-main { display: flex; flex-direction: column; gap: 0.3125rem; min-width: 0; }
.hb-drz-line { display: flex; align-items: baseline; gap: var(--space-2); min-width: 0; }
.hb-drz-name { flex: 1; min-width: 0; overflow: hidden; color: var(--foreground); font-size: 0.78125rem; font-weight: 500; text-overflow: ellipsis; white-space: nowrap; }
.hb-drz-meta { display: flex; flex: none; align-items: baseline; gap: var(--space-2); }
.hb-drz-size, .hb-drz-state { color: var(--muted-foreground); font-size: 0.71875rem; white-space: nowrap; }
.hb-drz-size { font-variant-numeric: tabular-nums; }
.hb-drz-state[data-status="done"] { color: var(--success); }
.hb-drz-state[data-status="error"] { color: var(--destructive); }
.hb-drz-progress-row { display: flex; align-items: center; gap: var(--space-2); min-width: 0; }
.hb-drz-bar {
  appearance: none;
  display: block;
  flex: 1;
  width: 100%;
  height: 0.25rem;
  min-width: 1.5rem;
  overflow: clip;
  border: 0 solid;
  border-radius: 62.4375rem;
  background: var(--border);
}
.hb-drz-bar::-webkit-progress-bar { background: var(--border); }
.hb-drz-bar::-webkit-progress-value {
  border-radius: 62.4375rem;
  background: var(--primary);
  transition: inline-size 0.25s ease-out;
}
.hb-drz-bar[data-live="true"]::-webkit-progress-value {
  background-image: linear-gradient(90deg, transparent, color-mix(in srgb, var(--foreground) 35%, transparent), transparent);
  background-size: 200% 100%;
  animation: hb-drz-sweep 1.2s ease-in-out infinite;
}
.hb-drz-bar::-moz-progress-bar {
  border-radius: 62.4375rem;
  background: var(--primary);
  transition: inline-size 0.25s ease-out;
}
.hb-drz-bar[data-live="true"]::-moz-progress-bar {
  background-image: linear-gradient(90deg, transparent, color-mix(in srgb, var(--foreground) 35%, transparent), transparent);
  background-size: 200% 100%;
  animation: hb-drz-sweep 1.2s ease-in-out infinite;
}
.hb-drz-pct { flex: none; min-width: 2rem; color: var(--muted-foreground); font-size: 0.71875rem; font-variant-numeric: tabular-nums; text-align: right; }
.hb-drz-check { width: 1.125rem; height: 1.125rem; margin-right: 0.375rem; color: var(--success); }
.hb-drz-check circle { fill: color-mix(in srgb, var(--success) 14%, transparent); stroke: none; }
.hb-drz-check path { stroke-dasharray: 14; stroke-dashoffset: 14; animation: hb-drz-draw 0.35s 0.05s ease forwards; }
.hb-drz-side { display: flex; align-items: center; gap: 0.125rem; }
.hb-drz-actions { display: flex; align-items: center; gap: 0.125rem; }
.hb-drz-rm {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.625rem;
  height: 1.625rem;
  min-width: 1.625rem;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: var(--muted-foreground);
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}
.hb-drz-rm:hover { background: color-mix(in srgb, var(--foreground) 8%, transparent); color: var(--foreground); }
.hb-drz-rm:focus-visible { outline: 0.125rem solid var(--primary); outline-offset: 0.0625rem; }
.hb-drz-rm svg { width: 0.8125rem; height: 0.8125rem; }
.hb-drz-retry { width: auto; padding: 0 0.4375rem; color: var(--primary); font-size: var(--type-xs); }
.hb-drz-error-message { margin: 0; color: var(--destructive); font-size: var(--type-xs); line-height: 1.4; }
.hb-drz-status { position: absolute; width: 0.0625rem; height: 0.0625rem; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.hb-drz[data-picker-only="true"] { display: contents; }
.hb-drz[data-picker-only="true"] .hb-drz-zone,
.hb-drz[data-picker-only="true"] .hb-drz-list { display: none; }
@keyframes hb-drz-march { to { stroke-dashoffset: -24; } }
@keyframes hb-drz-sweep { to { background-position: 100% 0; } }
@keyframes hb-drz-draw { to { stroke-dashoffset: 0; } }
@keyframes hb-drz-rise { from { opacity: 0; transform: translateY(0.25rem); } to { opacity: 1; transform: none; } }
@media (prefers-reduced-motion: reduce) {
  .hb-drz-zone, .hb-drz-icon, .hb-drz-bar, .hb-drz-rm, .hb-drz-border rect { transition: none; }
  .hb-drz-zone[data-drag="true"] .hb-drz-border rect,
  .hb-drz-bar[data-live="true"]::-webkit-progress-value,
  .hb-drz-bar[data-live="true"]::-moz-progress-bar,
  .hb-drz-file, .hb-drz-error { animation: none; }
  .hb-drz-check path { animation: none; stroke-dashoffset: 0; }
}
@media (forced-colors: active) {
  .hb-drz-zone:focus-visible, .hb-drz-rm:focus-visible { outline: 0.125rem solid CanvasText; }
  .hb-drz-bar { forced-color-adjust: auto; }
}
`;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileIdentity(file: File) {
  return JSON.stringify([file.name, file.size, file.type, file.lastModified]);
}

function matchesAccept(file: File, accept: string) {
  const tokens = accept
    .split(",")
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return tokens.some((token) => {
    if (token.startsWith(".")) return name.endsWith(token);
    if (!token.includes("/")) return false;
    const [group, subtype] = token.split("/");
    return subtype === "*" ? type.startsWith(`${group}/`) : type === token;
  });
}

function describeAccept(accept: string) {
  return accept
    .split(",")
    .map((token) => token.trim())
    .filter(Boolean)
    .map((token) => (token.startsWith(".") ? token.slice(1).toUpperCase() : token.split("/")[0]))
    .join(", ");
}

function extOf(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1, dot + 5) : "file";
}

export function validateDropzoneFiles(
  files: readonly File[],
  options: DropzoneValidationOptions = {},
): { accepted: File[]; rejected: DropzoneRejection[] } {
  const accept = options.accept ?? "";
  const maxSize = options.maxSize ?? DEFAULT_MAX_SIZE;
  const configuredMax = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxFiles = Number.isFinite(configuredMax)
    ? Math.max(0, Math.floor(configuredMax))
    : DEFAULT_MAX_FILES;
  const single = options.multiple === false;
  const cap = single ? Math.min(maxFiles, 1) : maxFiles;
  const existingFiles = options.existingFiles ?? [];
  const existingCount = single
    ? 0
    : Math.max(existingFiles.length, Math.max(0, Math.floor(options.existingCount ?? 0)));
  const seen = new Set(existingFiles.map(fileIdentity));
  const accepted: File[] = [];
  const rejected: DropzoneRejection[] = [];

  for (const file of files) {
    let reason: string | undefined;
    if (!matchesAccept(file, accept)) {
      reason = `This file type is not accepted${describeAccept(accept) ? ` (use ${describeAccept(accept)}).` : `.`}`;
    } else if (file.size > maxSize) {
      reason = `This file is over the ${formatBytes(maxSize)} limit.`;
    } else if (seen.has(fileIdentity(file))) {
      reason = "This file was already added.";
    } else if (existingCount + accepted.length >= cap) {
      reason = `Only ${cap} ${cap === 1 ? "file is" : "files are"} allowed.`;
    }

    if (reason) {
      rejected.push({ name: file.name, reason });
    } else {
      accepted.push(file);
      seen.add(fileIdentity(file));
    }
  }

  return { accepted, rejected };
}

const uploadIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
    <path d="M4 15v2a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-2" />
  </svg>
);

const alertIcon = (
  <svg
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="8" cy="8" r="6.25" />
    <path d="M8 4.75v3.5M8 11h.01" />
  </svg>
);

type LocalSelection = { row: DropzoneFile; file: File };

function clampProgress(progress: number) {
  return Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : 0;
}

function statusLabel(status: DropzoneStatus) {
  switch (status) {
    case "ready":
      return "Ready";
    case "queued":
      return "Queued";
    case "preparing":
      return "Preparing";
    case "uploading":
      return "Uploading";
    case "saving":
      return "Saving…";
    case "done":
      return "Saved";
    case "error":
      return "Failed";
    case "cancelled":
      return "Cancelled";
  }
}

export function Dropzone({
  accept = "",
  maxSize = DEFAULT_MAX_SIZE,
  maxFiles = DEFAULT_MAX_FILES,
  multiple = true,
  disabled = false,
  title = "Drop files here or browse",
  hint,
  size = "md",
  files: controlledFiles,
  onFiles,
  onFilesChange,
  onRemove,
  onRetry,
  ref,
  pickerOnly = false,
  onDragStateChange,
  className = "",
  style,
  ...rest
}: DropzoneProps) {
  const controlled = controlledFiles !== undefined;
  const pickerTransient = pickerOnly && !controlled;
  const [localEntries, setLocalEntries] = React.useState<LocalSelection[]>([]);
  const localEntriesRef = React.useRef(localEntries);
  const [errors, setErrors] = React.useState<DropzoneRejection[]>([]);
  const [dragging, setDragging] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);
  const depth = React.useRef(0);
  const sequence = React.useRef(0);
  const dragActive = React.useRef(false);
  const controlledFileRefs = React.useRef<File[]>([]);
  const hintId = React.useId();
  const idPrefix = React.useId();
  const rows = controlled ? controlledFiles : localEntries.map((entry) => entry.row);
  /**
   * The one polite announcement, derived rather than stored: an effect that
   * setState on every prop change would cascade renders, and progress ticks
   * must stay silent. The newest resolved row wins; otherwise the selection
   * count. Both only change on real events, so the live region speaks once.
   */
  const lastTerminal = rows.length
    ? [...rows].reverse().find((row) => TERMINAL_STATUSES.has(row.status))
    : undefined;
  const liveText = lastTerminal
    ? `${lastTerminal.name} ${
        lastTerminal.status === "done"
          ? "saved"
          : lastTerminal.status === "error"
            ? "failed"
            : "cancelled"
      }.`
    : rows.length
      ? `${rows.length} ${rows.length === 1 ? "file" : "files"} selected.`
      : "";

  React.useEffect(() => {
    if (!controlled) {
      controlledFileRefs.current = [];
      return;
    }
    controlledFileRefs.current = controlledFileRefs.current.filter((file) =>
      controlledFiles.some((row) => row.name === file.name && row.size === file.size),
    );
  }, [controlled, controlledFiles]);

  const updateDragState = React.useCallback(
    (next: boolean) => {
      if (dragActive.current === next) return;
      dragActive.current = next;
      setDragging(next);
      onDragStateChange?.(next);
    },
    [onDragStateChange],
  );

  const commitLocal = React.useCallback((next: LocalSelection[]) => {
    localEntriesRef.current = next;
    setLocalEntries(next);
  }, []);

  const browse = React.useCallback(() => {
    if (!disabled) input.current?.click();
  }, [disabled]);

  const add = React.useCallback(
    (incoming: File[]) => {
      if (disabled || incoming.length === 0) return;

      const currentRows = controlled
        ? controlledFiles
        : localEntriesRef.current.map((entry) => entry.row);
      const existingFiles = pickerTransient
        ? []
        : controlled
          ? controlledFileRefs.current
          : localEntriesRef.current.map((entry) => entry.file);
      const existingCount = pickerTransient
        ? 0
        : controlled
          ? currentRows.length
          : existingFiles.length;
      const result = validateDropzoneFiles(incoming, {
        accept,
        maxSize,
        maxFiles,
        multiple,
        existingFiles,
        existingCount,
      });

      setErrors(result.rejected);
      if (result.accepted.length === 0) return;

      const addedEntries = result.accepted.map((file) => {
        sequence.current += 1;
        return {
          file,
          row: {
            id: `${idPrefix.replace(/:/g, "")}-${sequence.current}`,
            name: file.name,
            size: file.size,
            progress: 0,
            status: "ready" as const,
          },
        };
      });

      if (controlled) {
        controlledFileRefs.current = [...existingFiles, ...result.accepted];
      } else if (!pickerTransient) {
        const next = multiple ? [...localEntriesRef.current, ...addedEntries] : addedEntries;
        commitLocal(next);
        onFilesChange?.(next.map((entry) => entry.file));
      }

      onFiles?.(result.accepted);
    },
    [
      accept,
      commitLocal,
      controlled,
      controlledFiles,
      disabled,
      idPrefix,
      maxFiles,
      maxSize,
      multiple,
      onFiles,
      onFilesChange,
      pickerTransient,
    ],
  );

  const clear = React.useCallback(() => {
    if (controlled) {
      if (onRemove) controlledFiles.forEach((row) => onRemove(row));
    } else if (!pickerTransient && localEntriesRef.current.length) {
      commitLocal([]);
      onFilesChange?.([]);
    }
    setErrors([]);
  }, [commitLocal, controlled, controlledFiles, onFilesChange, onRemove, pickerTransient]);

  React.useImperativeHandle(ref, () => ({ browse, add, clear }), [add, browse, clear]);

  const remove = React.useCallback(
    (row: DropzoneFile) => {
      if (disabled) return;
      if (!controlled && !pickerTransient) {
        const next = localEntriesRef.current.filter((entry) => entry.row.id !== row.id);
        commitLocal(next);
        onFilesChange?.(next.map((entry) => entry.file));
      }
      onRemove?.(row);
    },
    [commitLocal, controlled, disabled, onFilesChange, onRemove, pickerTransient],
  );

  const limits = [
    accept ? describeAccept(accept) : "Any file type",
    `up to ${formatBytes(maxSize)}`,
  ].join(", ");

  function hasFileTransfer(dataTransfer: DataTransfer) {
    return (
      Array.from(dataTransfer.types).some((type) => type.toLowerCase() === "files") ||
      Array.from(dataTransfer.items).some((item) => item.kind === "file")
    );
  }

  return (
    <div
      {...rest}
      className={`hb-drz ${className}`}
      style={style}
      data-size={size}
      data-picker-only={pickerOnly || undefined}
    >
      <style href="hb-dropzone" precedence="default">
        {css}
      </style>
      <button
        type="button"
        disabled={disabled}
        aria-describedby={hintId}
        className="hb-drz-zone"
        data-drag={dragging}
        onClick={browse}
        onDragEnter={(event) => {
          if (!hasFileTransfer(event.dataTransfer)) return;
          event.preventDefault();
          depth.current += 1;
          updateDragState(true);
        }}
        onDragOver={(event) => {
          if (!hasFileTransfer(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        }}
        onDragLeave={(event) => {
          if (!hasFileTransfer(event.dataTransfer)) return;
          event.preventDefault();
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) updateDragState(false);
        }}
        onDrop={(event) => {
          if (!hasFileTransfer(event.dataTransfer) || disabled) return;
          const dropped = Array.from(event.dataTransfer.files);
          if (dropped.length === 0) return;
          event.preventDefault();
          event.stopPropagation();
          depth.current = 0;
          updateDragState(false);
          add(dropped);
        }}
      >
        <svg className="hb-drz-border" aria-hidden="true">
          <rect width="100%" height="100%" rx="15" />
        </svg>
        <span className="hb-drz-icon">{uploadIcon}</span>
        <span className="hb-drz-copy">
          <span className="hb-drz-title">{title}</span>
          <span id={hintId} className="hb-drz-hint">
            {hint ?? limits}
          </span>
        </span>
        <input
          ref={input}
          type="file"
          hidden
          tabIndex={-1}
          accept={accept || undefined}
          multiple={multiple}
          disabled={disabled}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => {
            add(Array.from(event.currentTarget.files ?? []));
            event.currentTarget.value = "";
          }}
        />
      </button>
      {errors.length > 0 && (
        <ul className="hb-drz-errors" role="alert">
          {errors.slice(0, 3).map((rejection, index) => (
            <li key={`${rejection.name}-${index}`} className="hb-drz-error">
              {alertIcon}
              <span>
                {rejection.name}: {rejection.reason}
              </span>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <ul className="hb-drz-list" aria-label="Selected files">
          {rows.map((row) => {
            const progress = clampProgress(row.progress);
            const active = ACTIVE_STATUSES.has(row.status);
            const canRemove = controlled
              ? Boolean(onRemove)
              : !pickerTransient || Boolean(onRemove);
            return (
              <li key={row.id} className="hb-drz-file" data-status={row.status}>
                <span className="hb-drz-ext" aria-hidden="true">
                  {extOf(row.name)}
                </span>
                <div className="hb-drz-main">
                  <div className="hb-drz-line">
                    <span className="hb-drz-name" title={row.name}>
                      {row.name}
                    </span>
                    <span className="hb-drz-meta">
                      <span className="hb-drz-state" data-status={row.status}>
                        {statusLabel(row.status)}
                      </span>
                      <span className="hb-drz-size">{formatBytes(row.size)}</span>
                    </span>
                  </div>
                  {active && (
                    <div className="hb-drz-progress-row">
                      <progress
                        className="hb-drz-bar"
                        aria-label={`Progress for ${row.name}`}
                        max={1}
                        value={progress}
                        data-live={row.status === "uploading" || row.status === "preparing"}
                      />
                      <span className="hb-drz-pct">{Math.round(progress * 100)}%</span>
                    </div>
                  )}
                  {row.error && row.status === "error" && (
                    <p className="hb-drz-error-message" role="alert">
                      {row.error}
                    </p>
                  )}
                </div>
                <div className="hb-drz-side">
                  {row.status === "done" ? (
                    <svg
                      className="hb-drz-check"
                      viewBox="0 0 20 20"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      role="img"
                      aria-label="Saved"
                    >
                      <circle cx="10" cy="10" r="9" />
                      <path d="m6 10.3 2.7 2.7L14 7.6" />
                    </svg>
                  ) : null}
                  <div className="hb-drz-actions">
                    {row.status === "error" && onRetry && (
                      <button
                        type="button"
                        className="hb-drz-rm hb-drz-retry"
                        disabled={disabled}
                        aria-label={`Retry ${row.name}`}
                        onClick={() => onRetry(row)}
                      >
                        Retry
                      </button>
                    )}
                    {canRemove && (
                      <button
                        type="button"
                        className="hb-drz-rm"
                        disabled={disabled}
                        aria-label={`${active ? "Cancel" : "Remove"} ${row.name}`}
                        onClick={() => remove(row)}
                      >
                        <svg
                          viewBox="0 0 16 16"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.75"
                          strokeLinecap="round"
                          aria-hidden="true"
                        >
                          <path d="m3.5 3.5 9 9m0-9-9 9" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="hb-drz-status" role="status" aria-live="polite" aria-atomic="true">
        {liveText}
      </div>
    </div>
  );
}
