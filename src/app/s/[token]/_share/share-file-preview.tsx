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
 * a broken player.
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
      <div className="flex flex-col items-center gap-2 rounded-xl bg-card px-6 py-10 text-center shadow-[inset_0_0_0_1px_var(--border)]">
        <Icon name="cloud" size={22} className="text-muted-foreground/70" />
        <p className="text-[13.5px] font-medium text-foreground">
          This file can&apos;t be shown here right now
        </p>
        <p className="max-w-[36ch] text-[12.5px] leading-snug text-muted-foreground">
          Try the download button, or ask the sender for a fresh link.
        </p>
      </div>
    );
  }

  if (mode === "image") {
    return (
      <div className="flex items-center justify-center overflow-hidden rounded-xl bg-background/60 p-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={name}
          className="max-h-[65vh] w-auto max-w-full rounded-lg object-contain"
        />
      </div>
    );
  }

  if (mode === "video") {
    return (
      <video
        src={url}
        controls
        preload="metadata"
        className="mx-auto max-h-[65vh] w-full rounded-xl bg-black"
      >
        <track kind="captions" />
      </video>
    );
  }

  if (mode === "audio") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl bg-background/60 px-6 py-8">
        <span className="grid size-11 place-items-center rounded-xl bg-muted text-muted-foreground">
          <Icon name="mic" size={18} />
        </span>
        <p className="max-w-full truncate text-[13px] font-medium text-foreground">
          {name}
        </p>
        <audio src={url} controls preload="metadata" className="w-full max-w-[420px]">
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
        className="h-[65vh] w-full rounded-xl bg-background"
      />
    );
  }

  // Archives, office documents and anything else: this app never previews
  // formats it cannot open honestly, so it says so and offers the download.
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl bg-card px-6 py-10 text-center shadow-[inset_0_0_0_1px_var(--border)]">
      <Icon name="fileText" size={22} className="text-muted-foreground/70" />
      <p className="text-[13.5px] font-medium text-foreground">
        {contentType || "This file"} can&apos;t be opened in a browser
      </p>
      <p className="max-w-[36ch] text-[12.5px] leading-snug text-muted-foreground">
        Download it to open it on your device.
      </p>
    </div>
  );
}
