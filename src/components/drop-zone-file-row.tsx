'use client';

import { Icon, type IconName } from './icon';
import type { DropZoneFile } from './drop-zone-types';
import { formatBytes } from './drop-zone-utils';
import { DropZoneStatusMark } from './drop-zone-status';
import { NumberRoll } from './number-roll';
import { TextMorph } from './text-morph';
import { EASE_OUT, INTERACTION_FOCUS } from './ui-interaction-motion';

const action = `flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-default disabled:opacity-40 motion-reduce:transition-none ${INTERACTION_FOCUS}`;

/**
 * One file in the upload queue: name, size, a live percentage, and a bar.
 *
 * The bar is the point. The ring at the end of the row says the same thing in
 * one glyph for scanning a list of ten, while the full-width bar under the row
 * is what a person actually watches on a 60 MB video — it moves in real time
 * because `useDropZone` feeds it the XHR's own `upload.onprogress`, not a
 * timer. The bar spans the row's full width divided by the number of files in
 * the queue, so a batch reads as one stacked progress figure — `total` is only
 * for that; the ring keeps the per-file meaning exact. Under reduced motion it
 * still updates; only its transition is off.
 */

export function DropZoneFileRow({ row, total = 1, disabled, onRemove, onRetry }: {
  row: DropZoneFile; total?: number; disabled: boolean; onRemove: () => void; onRetry: () => void;
}) {
  const { file, status, progress, error } = row;
  const glyph: IconName = file.type.startsWith('image/') ? 'image' : file.type === 'application/pdf' || file.type.startsWith('text/') ? 'fileText' : 'file';
  const uploading = status === 'uploading';
  const errorId = `${row.id}-error`;
  const percent = Math.floor(progress * 100);

  return (
    <li className={`relative min-w-0 border-b ${status === 'error' ? 'border-destructive' : 'border-border'}`} aria-describedby={error ? errorId : undefined}>
      <div className="flex h-11 min-w-0 items-center gap-2 sm:gap-3">
        <span className="flex min-w-0 flex-1 items-center gap-2.5 text-[13px]">
          <Icon name={glyph} className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.75} />
          <span className="truncate" title={file.name}>{file.name}</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[12px] tabular-nums text-muted-foreground">
          <span className={`whitespace-nowrap ${status === 'error' ? 'text-destructive' : ''}`}>
            {status === 'error' ? <TextMorph>Failed</TextMorph> : (
              <>
                {formatBytes(file.size)}
                {uploading && <span className="ml-1"><span aria-hidden="true">· </span><NumberRoll value={percent} suffix="%" duration={400} /></span>}
              </>
            )}
          </span>
          <DropZoneStatusMark status={status} progress={progress} />
          <span className="sr-only">{status === 'done' ? 'Uploaded' : status === 'ready' ? 'Ready' : uploading ? 'Uploading' : 'Upload failed'}</span>
          {status === 'error' && (
            <button type="button" aria-label={`Retry upload of ${file.name}`} title="Retry upload" disabled={disabled} onClick={onRetry} className={action}>
              <Icon name="rotateCcw" size={14} className="size-3.5" strokeWidth={1.75} />
            </button>
          )}
          <button type="button" aria-label={`${uploading ? 'Cancel upload of' : 'Remove'} ${file.name}`} title={uploading ? 'Cancel upload' : 'Remove file'} disabled={disabled} onClick={onRemove} className={action}>
            <Icon name="close" size={14} className="size-3.5" strokeWidth={1.75} />
          </button>
        </span>
      </div>
      {error && <p id={errorId} className="pb-2.5 pl-[26px] pr-1 text-[11.5px] leading-relaxed text-destructive [overflow-wrap:anywhere]">{error}</p>}
      {(uploading || status === 'done') && (
        <span
          role={uploading ? 'progressbar' : undefined}
          aria-label={uploading ? `Upload progress for ${file.name}` : undefined}
          aria-valuemin={uploading ? 0 : undefined}
          aria-valuemax={uploading ? 100 : undefined}
          aria-valuenow={uploading ? percent : undefined}
          aria-hidden={uploading ? undefined : true}
          className="pointer-events-none absolute inset-x-0 -bottom-px h-[2px] overflow-hidden rounded-full bg-primary/12"
          style={{ width: `${100 / Math.max(1, total)}%` }}
        >
          <span
            className="block h-full origin-left rounded-full bg-primary transition-transform duration-200 motion-reduce:transition-none"
            style={{ transform: `scaleX(${progress})`, transitionTimingFunction: EASE_OUT }}
          />
        </span>
      )}
    </li>
  );
}
