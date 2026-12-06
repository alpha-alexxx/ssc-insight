"use client";

import { Icon } from "@/components/icon";

/**
 * The shared file's body. Answers exactly one question — "can this kind be
 * shown in a browser?" — and falls back to an honest empty state when the
 * answer is no. A null URL means signing failed, not that the file is
 * empty, so the fallback points at the download button.
 */

const EMPTY =
  "flex min-h-[280px] flex-col items-center justify-center px-6 py-10 text-center";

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
      <div className={EMPTY}>
        <span className="mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon name="cloud" size={16} />
        </span>
        <p className="text-[13.5px] font-medium text-foreground">
          Preview unavailable
        </p>
        <p className="mt-1 max-w-[36ch] text-xs leading-5 text-muted-foreground">
          The secure link couldn&apos;t be created. Try the download button, or
          ask the sender for a fresh link.
        </p>
      </div>
    );
  }

  if (mode === "image") {
    return (
      <div className="flex min-h-[280px] items-center justify-center bg-muted/30 p-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={name}
          className="max-h-[62vh] max-w-full rounded-[var(--radius-card)] object-contain"
        />
      </div>
    );
  }

  if (mode === "video") {
    return (
      <div className="flex items-center justify-center bg-neutral-950">
        <video
          src={url}
          controls
          preload="metadata"
          className="max-h-[62vh] w-full"
        >
          <track kind="captions" />
        </video>
      </div>
    );
  }

  if (mode === "audio") {
    return (
      <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 px-6 py-10">
        <span className="grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
          <Icon name="mic" size={16} />
        </span>
        <p className="max-w-full truncate text-[13px] font-medium text-foreground">
          {name}
        </p>
        <audio
          src={url}
          controls
          preload="metadata"
          className="w-full max-w-[400px]"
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
        className="h-[62vh] min-h-[400px] w-full bg-background"
      />
    );
  }

  // Archives, office documents, anything else: say so, offer the download.
  return (
    <div className={EMPTY}>
      <span className="mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon name="fileText" size={16} />
      </span>
      <p className="text-[13.5px] font-medium text-foreground">
        No preview for this file type
      </p>
      <p className="mt-1 max-w-[36ch] text-xs leading-5 text-muted-foreground">
        {contentType || "This file"} can&apos;t be opened in a browser —
        download it to view.
      </p>
    </div>
  );
}
