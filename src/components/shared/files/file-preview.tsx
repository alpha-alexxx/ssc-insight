"use client";

import { Icon } from "@/components/icon";
import { TrackPlayer } from "@/components/track-player";
import { VideoPlayer } from "@/components/video-player";
import type { CloudFileView } from "@/lib/storage/file-view";
import { KindGlyph } from "./file-stage";

/**
 * The per-kind preview body, rendered inside the stage.
 *
 *  - video      the hairline player: filmstrip scrubber, keyboard J/K/L
 *  - audio      the lacquered track player with its scrubbable waveform
 *  - pdf        an inline frame over the signed URL, with the way out visible
 *               even if a content policy or the browser refuses to render it
 *  - everything else
 *               a card that says plainly this app cannot open the file here —
 *               an archive is never unzipped by decision, and an office
 *               document has no renderer — and offers Download
 *
 * Media URLs are signed and short-lived; a player that outlives its URL is
 * reloaded with the list (the query refetches on focus), not repaired in place.
 */

export function FilePreview({ file }: { file: CloudFileView }) {
  // Images have the grid's viewer as their primary surface, but the stage can
  // still be asked to show one (the picker's preview), so it handles them.
  if (file.kind === "image" && file.url) {
    return (
      <div className="flex min-h-full items-center justify-center p-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={file.url}
          alt={file.name}
          className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain"
        />
      </div>
    );
  }

  if (file.kind === "video" && file.url) {
    return (
      <div className="p-4">
        <VideoPlayer
          src={file.url}
          label={file.name}
          className="mx-auto w-full max-w-[900px] overflow-hidden rounded-xl"
        />
      </div>
    );
  }

  if (file.kind === "audio" && file.url) {
    return (
      <div className="flex min-h-full items-center justify-center p-4 sm:p-8">
        <TrackPlayer
          label={`Play ${file.name}`}
          tracks={[
            {
              id: file.id,
              title: file.name,
              artist: "Cloud storage",
              duration: 0,
              src: file.url,
            },
          ]}
          className="w-full max-w-[560px]"
        />
      </div>
    );
  }

  if (file.kind === "pdf" && file.url) {
    return (
      <div className="flex min-h-full flex-col">
        {/*
          The frame is the fastest way to read a PDF; when it cannot render
          (a strict policy, or the browser's own viewer is off) the row below
          is the honest way out, and it is always visible.
        */}
        <iframe
          src={file.url}
          title={`Preview of ${file.name}`}
          className="min-h-[60vh] w-full flex-1 border-0 bg-background"
        />
        <p className="px-4 py-2 text-[11.5px] text-muted-foreground">
          If the document doesn&apos;t appear, use{" "}
          <a
            href={file.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
          >
            Open in a new tab
          </a>{" "}
          or download it below.
        </p>
      </div>
    );
  }

  return <UnpreviewableFile file={file} />;
}

/**
 * Archives and office documents: this app deliberately never unzips anything,
 * and there is no docx/xlsx renderer — so the card says exactly that instead
 * of showing a broken frame.
 */
export function UnpreviewableFile({ file }: { file: CloudFileView }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <KindGlyph kind={file.kind} />
      </span>
      <p className="text-[14px] font-medium text-foreground">
        This file can&apos;t be opened here
      </p>
      <p className="max-w-[36ch] text-[12.5px] leading-snug text-muted-foreground">
        {file.kind === "archive"
          ? "Archives are stored and downloaded as they are — this app doesn't open them."
          : "Documents are stored for their import, not rendered here."}{" "}
        Download it to look inside.
      </p>
      {file.downloadUrl ? (
        <a
          href={file.downloadUrl}
          download={file.name}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-medium text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <Icon name="download" size={13} />
          Download {file.name}
        </a>
      ) : null}
    </div>
  );
}
