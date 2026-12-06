import type { Metadata } from "next";
import Link from "next/link";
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
 * The card reads as a sealed access slip rather than a marketing panel: a seal
 * bar states the link's trust contract, the header pairs the file's own seal
 * tile with its name and the facts that matter, the preview sits in a matte
 * well, and the footer carries provenance and the expiry clock. A live link
 * rules the card's top edge in the accent; an expired or unknown one rules it
 * in neutral, so the state is legible before a word is read.
 *
 * Every failure — unknown token, revoked link, expired link, file in Trash, page
 * rendered while storage is unconfigured — lands on the same card geometry with
 * one recovery action. `robots: noindex` keeps a pasted link out of an index.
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

const KIND_LABEL: Record<string, string> = {
  image: "Image",
  pdf: "PDF",
  doc: "Document",
  sheet: "Spreadsheet",
  text: "Text file",
  video: "Video",
  audio: "Audio",
  archive: "Archive",
  other: "File",
};

const CARD =
  "overflow-hidden rounded-[calc(var(--radius-panel)+0.375rem)] border border-border bg-card text-card-foreground shadow-[var(--elev-pop)]";

const PRIMARY_ACTION =
  "inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-primary px-4 text-[13.5px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const SECONDARY_ACTION =
  "inline-flex h-10 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-transparent px-4 text-[13.5px] font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const DOT = (
  <span aria-hidden="true" className="text-muted-foreground/40">
    ·
  </span>
);

export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;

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
  const fileKind = KIND_LABEL[share.file.kind] ?? KIND_LABEL.other;
  const fileIcon = KIND_ICON[share.file.kind] ?? KIND_ICON.other;

  return (
    <Shell>
      <section
        aria-labelledby="shared-file-title"
        className="w-full max-w-[860px]"
      >
        <div className={CARD}>
          {/* The seal edge: accent while the link is live, neutral if the file
              can no longer be signed. It is a state, not ornament. */}
          <div
            aria-hidden="true"
            className={downloadUrl ? "h-1 bg-primary" : "h-1 bg-muted-foreground/25"}
          />

          {/* ── seal bar ─────────────────────────────────────────────── */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-border px-4 py-2.5 sm:px-6">
            <p className="flex min-w-0 items-center gap-2 text-[11.5px] font-medium text-muted-foreground">
              <Icon name="lock" size={12} className="shrink-0" />
              <span className="truncate">
                View-only link — anyone with it can view, nobody can edit
              </span>
            </p>
            <Link
              href="/"
              className="rounded-full text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              SSC Insight
            </Link>
          </div>

          {/* ── file identity and the one action ─────────────────────── */}
          <header className="grid gap-5 px-4 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start sm:gap-6 sm:px-6 sm:py-6">
            <div className="flex min-w-0 items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-card)] border border-border bg-muted/50 text-foreground">
                <Icon name={fileIcon} size={20} />
              </span>

              <div className="min-w-0">
                <h1
                  id="shared-file-title"
                  className="text-pretty break-words font-serif text-[20px] font-semibold leading-snug tracking-[-0.02em] text-foreground sm:text-[23px]"
                >
                  {share.file.name}
                </h1>

                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-muted-foreground">
                  <span>{fileKind}</span>
                  {DOT}
                  <span className="tabular-nums">
                    {formatBytes(share.file.byteSize)}
                  </span>
                  {share.expiresAt ? (
                    <>
                      {DOT}
                      <span>
                        Expires{" "}
                        <time dateTime={share.expiresAt.toISOString()}>
                          {shortDate(share.expiresAt)}
                        </time>
                      </span>
                    </>
                  ) : (
                    <>
                      {DOT}
                      <span>No expiry set by the sender</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex gap-2 sm:flex-col sm:items-stretch">
              {downloadUrl ? (
                <a
                  href={downloadUrl}
                  download={share.file.name}
                  className={`${PRIMARY_ACTION} flex-1 sm:flex-none`}
                >
                  <Icon name="download" size={15} />
                  Download
                </a>
              ) : (
                <span
                  role="status"
                  className="inline-flex h-10 flex-1 items-center justify-center rounded-[var(--radius-control)] bg-muted px-4 text-[13px] font-medium text-muted-foreground sm:flex-none"
                >
                  Download unavailable
                </span>
              )}

              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${SECONDARY_ACTION} flex-1 sm:flex-none`}
                >
                  Open in new tab
                  <Icon name="arrowUpRight" size={13} />
                </a>
              ) : null}
            </div>
          </header>

          {/* ── the preview well ─────────────────────────────────────── */}
          <div className="border-t border-border bg-muted/25 p-3 sm:p-5">
            <div className="overflow-hidden rounded-[var(--radius-panel)] border border-border bg-background">
              <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2.5">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-foreground">
                  <Icon
                    name="eye"
                    size={13}
                    className="shrink-0 text-muted-foreground"
                  />
                  Preview
                </span>
                <span className="shrink-0 text-[11.5px] text-muted-foreground">
                  {url ? "Temporary signed link" : "Signing unavailable"}
                </span>
              </div>

              <div className="min-h-[320px]">
                <ShareFilePreview
                  mode={mode}
                  name={share.file.name}
                  url={url}
                  contentType={share.file.contentType}
                />
              </div>
            </div>
          </div>

          {/* ── provenance and the clock ─────────────────────────────── */}
          <footer className="flex flex-col gap-3 border-t border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="flex items-start gap-2.5 text-[12px] leading-5 text-muted-foreground">
              <Icon
                name="shield"
                size={14}
                className="mt-0.5 shrink-0 text-muted-foreground"
              />
              <span>
                No account needed. Links are temporary and can be revoked by
                the sender at any time.
              </span>
            </p>

            {share.expiresAt ? (
              <p className="shrink-0 text-[12px] tabular-nums text-muted-foreground">
                <time dateTime={share.expiresAt.toISOString()}>
                  Expires {shortDate(share.expiresAt)}
                </time>
              </p>
            ) : (
              <p className="shrink-0 text-[12px] text-muted-foreground">
                Final download uses a secure, expiring address
              </p>
            )}
          </footer>
        </div>

        <p className="mt-5 text-center text-[11.5px] leading-5 text-muted-foreground">
          Shared from{" "}
          <Link
            href="/"
            className="font-medium text-foreground underline decoration-border underline-offset-2 transition-colors hover:decoration-foreground"
          >
            SSC Insight
          </Link>
          , a private mock tracker for SSC aspirants.
        </p>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-secondary/35 px-4 py-8 text-foreground sm:px-6 sm:py-14">
      {children}
    </main>
  );
}

function UnavailableCard({ title, body }: { title: string; body: string }) {
  return (
    <section aria-labelledby="shared-file-unavailable" className="w-full max-w-[440px]">
      <div className={CARD}>
        <div aria-hidden="true" className="h-1 bg-muted-foreground/30" />

        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <Icon name="lock" size={12} className="shrink-0 text-muted-foreground" />
          <p className="text-[11.5px] font-medium text-muted-foreground">
            Shared file
          </p>
        </div>

        <div className="px-6 py-9 text-center">
          <span className="mx-auto grid size-12 place-items-center rounded-[var(--radius-card)] border border-border bg-muted/50 text-muted-foreground">
            <Icon name="lock" size={20} />
          </span>

          <h1
            id="shared-file-unavailable"
            className="mt-4 font-serif text-[20px] font-semibold tracking-[-0.02em] text-foreground"
          >
            {title}
          </h1>

          <p className="mx-auto mt-2 max-w-[38ch] text-[13px] leading-6 text-muted-foreground">
            {body}
          </p>

          <Link href="/" className={`${PRIMARY_ACTION} mt-6 w-full`}>
            Go to SSC Insight
          </Link>

          <p className="mt-3 text-[11.5px] leading-5 text-muted-foreground">
            If you expected access, ask the sender for a fresh link.
          </p>
        </div>
      </div>
    </section>
  );
}

function shortDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
