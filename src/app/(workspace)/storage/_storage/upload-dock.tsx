"use client";

import * as React from "react";
import { DropZone, type DropZoneHandle } from "@/components/drop-zone";
import { Icon } from "@/components/icon";
import { cn } from "@/lib/utils";
import { formatBytes, type CloudFileView } from "@/lib/storage/file-view";

/**
 * The upload bar view for `/storage`, built on the house `DropZone`.
 *
 * `src/components/drop-zone.tsx` (itself the adapted Hyperblur `input-file-drop`)
 * already owns everything an upload queue needs and is easy to duplicate badly:
 * a depth-counted drag target, paste, an abort controller per row, a monotonic
 * progress writer, Retry after a failure, duplicate/size/type rejection with a
 * reason, and one polite live region that announces every change. This file is
 * only the wiring: it points that queue at the real upload path, at the open
 * folder, and at the remaining quota — and then gets out of the way.
 *
 * **Docked, never modal.** The drop area is a wide strip above the listing
 * while files are in flight, and its per-file rows carry a real progress bar.
 * A 60 MB video then shows a line that actually moves instead of a spinner,
 * cancel is a button next to the file, and a failure is a Retry in place rather
 * than a toast that scrolls away. When the zone's last row settles the dock
 * retires itself after a short beat, leaving the new files in the grid.
 *
 * **One queue, one truth.** The page's Upload buttons, the manager's Upload
 * button and a drag anywhere on the page all arrive through the imperative
 * handle (`browse`, `drop`), so the dock is the only place bytes are queued —
 * two drop targets that each start their own batch is how one file lands twice.
 *
 * **Compact by construction.** The dock shares the page with the files, so its
 * own drop target drops the fixed 152 px well (a class on the zone) and keeps
 * the per-file rows, which is where the progress actually is.
 */

export interface UploadQueue {
  /** Open the OS file picker. */
  browse: () => void;
  /** Queue files that were dropped somewhere else on the page. */
  add: (files: File[]) => void;
}

export interface UploadDockProps {
  /** Uploads one file, reporting progress and honouring the abort signal. */
  uploadOne: (
    file: File,
    context: { progress: (fraction: number) => void; signal: AbortSignal },
  ) => Promise<CloudFileView>;
  /** Bytes and seats left; numbers only, never a guess before usage answers. */
  remaining: { bytes: number; files: number } | null;
  onUploaded: (file: CloudFileView) => void;
  /** Hands the page the queue so its own controls drive this one instance. */
  onReady?: (queue: UploadQueue) => void;
  disabled?: boolean;
  className?: string;
}

/** Everything the library stores, as the native input's `accept` syntax. */
const ACCEPT = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  ".docx",
  ".xlsx",
  ".csv",
  ".txt",
  ".mp4",
  ".webm",
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".zip",
  ".rar",
].join(",");

export function UploadDock({
  uploadOne,
  remaining,
  onUploaded,
  onReady,
  disabled = false,
  className,
}: UploadDockProps) {
  /**
   * The mount `DropZone` gets its imperative ref through. It unmounts when the
   * queue empties, so the next batch starts from an empty zone — a dock that
   * keeps finished rows would greet the next upload with yesterday's files.
   */
  const [active, setActive] = React.useState(false);
  const handle = React.useRef<DropZoneHandle | null>(null);
  const retiring = React.useRef<number | null>(null);

  const uploader = React.useCallback(
    (file: File, context: { progress: (f: number) => void; signal: AbortSignal }) =>
      uploadOne(file, context).then((stored) => {
        onUploaded(stored);
      }),
    [onUploaded, uploadOne],
  );

  const open = React.useCallback(() => {
    if (retiring.current) window.clearTimeout(retiring.current);
    retiring.current = null;
    setActive(true);
  }, []);

  // The page needs a stable handle, so `browse`/`add` are handed up once and
  // read the live ref when they run — never a stale closure over `active`.
  React.useEffect(() => {
    onReady?.({
      browse: () => {
        open();
        // The zone mounts on the next commit; opening the picker has to wait
        // for its input to exist, so it is scheduled rather than called now.
        window.requestAnimationFrame(() => handle.current?.browse());
      },
      add: (files) => {
        if (!files.length || disabled) return;
        open();
        window.requestAnimationFrame(() => handle.current?.drop(files));
      },
    });
  }, [disabled, onReady, open]);

  const settle = React.useCallback(() => {
    // `useDropZone` reports the remaining rows; an empty list means every row
    // settled or was removed, and the dock can retire after a beat.
    if (retiring.current) window.clearTimeout(retiring.current);
    retiring.current = window.setTimeout(() => {
      setActive(false);
      retiring.current = null;
    }, 1600);
  }, []);

  const lastCount = React.useRef(0);
  /**
   * What the header says.
   *
   * The zone reports its rows only as a list of files, so two facts are tracked
   * here as they pass: how many files the batch holds (the `onFilesChange`
   * list) and the highest progress seen for each name (the per-row `progress`
   * writer). Neither drives the rows — the zone owns those — they only fill the
   * one-line summary a person reads before looking at the bars.
   */
  const [total, setTotal] = React.useState(0);
  const [progressByName, setProgressByName] = React.useState<Record<string, number>>(
    {},
  );
  const handleFilesChange = React.useCallback(
    (files: File[]) => {
      const previous = lastCount.current;
      lastCount.current = files.length;
      setTotal((current) => Math.max(current, files.length));
      if (files.length === 0 && previous > 0) settle();
    },
    [settle],
  );

  const report = React.useCallback(
    (name: string, fraction: number) =>
      setProgressByName((current) =>
        current[name] !== undefined && current[name] >= fraction
          ? current
          : { ...current, [name]: fraction },
      ),
    [],
  );

  /** Average of every file started, which is what "38%" should mean for a batch. */
  const overall = React.useMemo(() => {
    const values = Object.values(progressByName);
    if (!values.length) return 0;
    return Math.round((values.reduce((sum, each) => sum + each, 0) / values.length) * 100);
  }, [progressByName]);

  React.useEffect(
    () => () => {
      if (retiring.current) window.clearTimeout(retiring.current);
    },
    [],
  );

  if (!active) return null;

  return (
    <section
      aria-label="Upload queue"
      className={cn(
        "rounded-xl bg-card p-3 shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
    >
      <header className="mb-2 flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-1.5 text-[12.5px] font-medium text-foreground">
          <Icon name="upload" size={13} className="shrink-0 text-primary" />
          <span className="truncate">
            {total > 1 ? `Uploading ${total} files` : "Uploading"}
          </span>
          {overall > 0 ? (
            <span
              role="progressbar"
              aria-label="Overall upload progress"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={overall}
              className="ml-1 text-[11.5px] font-normal tabular-nums text-muted-foreground"
            >
              {overall}%
            </span>
          ) : null}
        </h2>
        <button
          type="button"
          onClick={() => setActive(false)}
          className="cursor-pointer rounded px-1.5 py-0.5 text-[11.5px] text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          Hide
        </button>
      </header>
      <DropZone
        ref={handle}
        multiple
        accept={ACCEPT}
        maxFiles={remaining ? Math.max(1, remaining.files) : undefined}
        maxSize={remaining ? Math.max(1, remaining.bytes) : undefined}
        disabled={disabled}
        onUpload={(file, context) =>
          uploader(file, {
            signal: context.signal,
            // Keep the header's overall figure in step with the row's own bar.
            progress: (fraction) => {
              context.progress(fraction);
              report(file.name, fraction);
            },
          })
        }
        onFilesChange={handleFilesChange}
        title="Drop files to add more"
        /* The zone keeps its own geometry. It is a drop target first, and its
           comfortable size is what makes "drop the rest of the batch here"
           obvious while the rows below report progress; squeezing it with
           arbitrary child selectors is how a shared component starts drifting
           from the way every other surface draws it. */
        className="mt-3"
        hint={
          remaining
            ? `${formatBytes(Math.max(0, remaining.bytes))} and ${remaining.files} ${
                remaining.files === 1 ? "seat" : "seats"
              } left · images, documents, media and archives`
            : "Images, documents, media and archives"
        }
      />
    </section>
  );
}

export default UploadDock;
