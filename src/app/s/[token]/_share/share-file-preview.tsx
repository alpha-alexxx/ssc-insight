"use client";

import { Icon } from "@/components/icon";

/**
 * The shared file's body.
 *
 * Deliberately small and self-contained: the public page has no query client,
 * no session and no stage, so it cannot reuse the workspace's `FilePreview`
 * (which expects a full `CloudFileView` and the app's players). What it needs is
 * exactly one question answered — "can this kind be shown in a browser?" — and
 * an honest card when the answer is no.
 *
 * A null URL means signing failed, not that the file is empty; the download
 * footer carries the recovery, so the body says so plainly instead of rendering
 * a broken player. Every surface keeps the card's radius scale, so the well
 * reads as one piece of paper in both `mira` and `sera`.
 */
export function ShareFilePreview({
  mode,
  name,
  url,
  contentType,
}: {
  mode: "image" | "video" | "audio" | "pdf" | "download";
  name: string;
  url: string | null;
  contentType: string;
}) {
  if (!url) {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 px-6 py-10 text-center">
        <span className="grid size-10 place-items-center rounded-[var(--radius-card)] bg-muted text-muted-foreground">
          <Icon name="cloud" size={18} />
        </span>
        <p className="mt-1 text-[13.5px] font-medium text-foreground">
          This file can&apos;t be shown here right now
        </p>
        <p className="max-w-[36ch] text-[12.5px] leading-5 text-muted-foreground">
          Try the download button, or ask the sender for a fresh link.
        </p>
      </div>
    );
  }

  if (mode === "image") {
    return (
      <div className="flex min-h-[320px] items-center justify-center overflow-hidden bg-muted/30 p-2 sm:p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={name}
          className="max-h-[62vh] w-auto max-w-full rounded-[var(--radius-card)] object-contain"
        />
      </div>
    );
  }

  if (mode === "video") {
    return (
      <div className="flex min-h-[320px] items-center justify-center bg-black/95 p-2 sm:p-3">
        <video
          src={url}
          controls
          preload="metadata"
          className="mx-auto max-h-[62vh] w-full rounded-[var(--radius-card)]"
        >
          <track kind="captions" />
        </video>
      </div>
    );
  }

  if (mode === "audio") {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center gap-4 px-6 py-10">
        <span className="grid size-11 place-items-center rounded-[var(--radius-card)] bg-muted text-muted-foreground">
          <Icon name="mic" size={18} />
        </span>
        <p className="max-w-full truncate text-[13px] font-medium text-foreground">
          {name}
        </p>
        <audio
          src={url}
          controls
          preload="metadata"
          className="w-full max-w-[420px]"
        >
          <track kind="captions" />
        </audio>
      </div>
    );
  }

  if (mode === "pdf") {
    return (
      <iframe
        src={url}
        title={name}
        className="h-[62vh] min-h-[420px] w-full bg-background"
      />
    );
  }

  // Archives, office documents and anything else: this app never previews
  // formats it cannot open honestly, so it says so and offers the download.
  return (
    <div className="flex min-h-[320px] flex-col items-center justify-center gap-2 px-6 py-10 text-center">
      <span className="grid size-10 place-items-center rounded-[var(--radius-card)] bg-muted text-muted-foreground">
        <Icon name="fileText" size={18} />
      </span>
      <p className="mt-1 text-[13.5px] font-medium text-foreground">
        {contentType || "This file"} can&apos;t be opened in a browser
      </p>
      <p className="max-w-[36ch] text-[12.5px] leading-5 text-muted-foreground">
        Download it to open it on your device.
      </p>
    </div>
  );
}
