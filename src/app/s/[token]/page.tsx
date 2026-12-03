import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/badge";
import { Icon, type IconName } from "@/components/icon";
import { formatBytes } from "@/lib/storage/file-view";
import { isShareExpired, sharePreviewMode } from "@/lib/storage/share-core";
import { resolvePublicShare } from "@/lib/storage/share";
import { signedGetUrl } from "@/lib/storage/client";
import { storageConfig } from "@/lib/storage/config";
import { ShareFilePreview } from "./_share/share-file-preview";

export const dynamic = "force-dynamic";

/**
 * `/s/<token>` — a shared file, for somebody who may have no account.
 *
 * Deliberately outside `(workspace)`: no sidebar, no session, no chrome. A
 * recipient opened a link a classmate pasted, and the page's whole job is to
 * show one file and offer a download.
 *
 * Every failure — unknown token, revoked link, expired link, file in Trash, page
 * rendered while storage is unconfigured — lands on the SAME card with the SAME
 * words, because the differences are each a small oracle about somebody's
 * library. `robots: noindex` keeps a pasted link out of a search index.
 */

const KIND_ICON: Record<string, IconName> = {
  image: "image",
  pdf: "fileText",
  doc: "file",
  sheet: "report",
  text: "clipboard",
  video: "play",
  audio: "mic",
  archive: "folder",
  other: "file",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  // The name is deliberately absent until the page resolves it: a metadata
  // heading that named a file the visitor is not allowed to see would leak it
  // into a preview card before the 404 renders.
  return {
    title: "Shared file · SSC Insight",
    description: "A file shared from SSC Insight cloud storage.",
    robots: { index: false, follow: false },
    alternates: { canonical: `/s/${token}` },
  };
}

export default async function SharedFilePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const config = storageConfig();
  const share = config.enabled ? await resolvePublicShare(token) : null;

  // One resolver for every "you cannot see this" case.
  if (!share) {
    return (
      <Shell>
        <UnavailableCard
          title="This link is not available"
          body="It may have expired, or the file may have been removed. Ask the sender for a new link."
        />
      </Shell>
    );
  }

  const now = new Date();
  if (isShareExpired(share.expiresAt, now)) {
    return (
      <Shell>
        <UnavailableCard
          title="This link has expired"
          body="The person who shared this file set it to expire. Ask them for a fresh link."
        />
      </Shell>
    );
  }

  let url: string | null = null;
  let downloadUrl: string | null = null;
  try {
    url = signedGetUrl(share.file.objectKey);
    downloadUrl = signedGetUrl(share.file.objectKey, {
      downloadName: share.file.name,
    });
  } catch {
    url = null;
    downloadUrl = null;
  }

  const mode = sharePreviewMode(share.file.kind);

  return (
    <Shell>
      <div className="w-full max-w-2xl">
        <div className="overflow-hidden rounded-2xl bg-card text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]">
          <header className="flex items-start gap-3 border-b border-border/60 px-5 py-4">
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-muted/60 text-muted-foreground">
              <Icon name={KIND_ICON[share.file.kind] ?? "file"} size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-[15px] font-semibold leading-tight text-foreground">
                {share.file.name}
              </h1>
              <p className="mt-0.5 text-[12px] text-muted-foreground">
                {formatBytes(share.file.byteSize)}
                {share.expiresAt ? (
                  <> · Link expires {shortDate(share.expiresAt)}</>
                ) : (
                  <> · Shared file</>
                )}
              </p>
            </div>
            <Badge tone="neutral" size="sm">
              View only
            </Badge>
          </header>

          <div className="bg-muted/30 p-4">
            <ShareFilePreview
              mode={mode}
              name={share.file.name}
              url={url}
              contentType={share.file.contentType}
            />
          </div>

          <footer className="flex flex-wrap items-center gap-3 border-t border-border/60 px-5 py-4">
            {downloadUrl ? (
              <a
                href={downloadUrl}
                className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                download={share.file.name}
              >
                <Icon name="download" size={15} />
                Download
              </a>
            ) : (
              <p className="text-[12.5px] text-muted-foreground">
                This file cannot be downloaded right now. Try again shortly.
              </p>
            )}
            <p className="text-[11.5px] text-muted-foreground">
              Shared from SSC Insight · view only
            </p>
          </footer>
        </div>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-5 py-16 text-foreground">
      {children}
    </main>
  );
}

function UnavailableCard({ title, body }: { title: string; body: string }) {
  return (
    <div
      role="note"
      className="w-full max-w-md rounded-2xl bg-card px-6 py-10 text-center text-card-foreground shadow-[inset_0_0_0_1px_var(--border)]"
    >
      <span className="mx-auto grid size-11 place-items-center rounded-xl bg-muted/60 text-muted-foreground">
        <Icon name="lock" size={19} />
      </span>
      <p className="mt-4 text-[15px] font-semibold text-foreground">{title}</p>
      <p className="mx-auto mt-1.5 max-w-[42ch] text-[13px] leading-relaxed text-muted-foreground">
        {body}
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex items-center rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
      >
        Go to SSC Insight
      </Link>
    </div>
  );
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
