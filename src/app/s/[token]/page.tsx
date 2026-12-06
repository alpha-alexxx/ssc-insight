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
 * One card, three bands: identity + action, edge-to-edge preview, and a
 * one-line footer carrying provenance. The 2px top edge is the link's
 * state: accent while live, neutral when it can't be signed.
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
  text: "Text",
  video: "Video",
  audio: "Audio",
  archive: "Archive",
  other: "File",
};

const CARD =
  "overflow-hidden rounded-[calc(var(--radius-panel)+0.375rem)] border border-border bg-card text-card-foreground shadow-[var(--elev-pop)]";

const BTN_PRIMARY =
  "inline-flex h-9 items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-primary px-3.5 text-[13px] font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const BTN_GHOST_ICON =
  "inline-flex size-9 shrink-0 items-center justify-center rounded-[var(--radius-control)] text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-2 focus-visible:ring-offset-background";

const Dot = () => (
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
        <StatusCard
          title="This link isn't available"
          body="It may have expired, or the file may have been removed. Ask the sender for a new link."
        />
      </Shell>
    );
  }

  if (isShareExpired(share.expiresAt, new Date())) {
    return (
      <Shell>
        <StatusCard
          title="This link has expired"
          body="The sender set this link to expire. Ask them for a fresh link."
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
  const fileIcon = KIND_ICON[share.file.kind] ?? KIND_ICON.other;
  const fileKind = KIND_LABEL[share.file.kind] ?? KIND_LABEL.other;

  return (
    <Shell>
      <section
        aria-labelledby="shared-file-title"
        className="w-full max-w-[720px]"
      >
        <div className={CARD}>
          {/* State edge: accent while the link signs, neutral otherwise. */}
          <div
            aria-hidden="true"
            className={downloadUrl ? "h-0.5 bg-primary" : "h-0.5 bg-border"}
          />

          {/* ── Identity + the one action ─────────────────────────── */}
          <header className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
            <div className="flex min-w-0 items-center gap-3.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-[var(--radius-card)] border border-border bg-muted/50 text-foreground">
                <Icon name={fileIcon} size={18} />
              </span>

              <div className="min-w-0">
                <h1
                  id="shared-file-title"
                  title={share.file.name}
                  className="line-clamp-2 text-pretty break-words font-serif text-[17px] font-semibold leading-snug tracking-[-0.01em] sm:text-lg"
                >
                  {share.file.name}
                </h1>

                <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/60 px-1.5 py-px text-[10.5px] font-medium text-foreground">
                    <Icon name="lock" size={9} />
                    View only
                  </span>
                  <span>{fileKind}</span>
                  <Dot />
                  <span className="tabular-nums">
                    {formatBytes(share.file.byteSize)}
                  </span>
                  <Dot />
                  {share.expiresAt ? (
                    <span>
                      Expires{" "}
                      <time dateTime={share.expiresAt.toISOString()}>
                        {shortDate(share.expiresAt)}
                      </time>
                    </span>
                  ) : (
                    <span>No expiry</span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 max-sm:w-full">
              {downloadUrl ? (
                <a
                  href={downloadUrl}
                  download={share.file.name}
                  className={`${BTN_PRIMARY} max-sm:flex-1`}
                >
                  <Icon name="download" size={14} />
                  Download
                </a>
              ) : (
                <span
                  role="status"
                  className="inline-flex h-9 items-center justify-center rounded-[var(--radius-control)] bg-muted px-3.5 text-[13px] font-medium text-muted-foreground max-sm:flex-1"
                >
                  Download unavailable
                </span>
              )}

              {url ? (
                <a
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open in new tab"
                  title="Open in new tab"
                  className={BTN_GHOST_ICON}
                >
                  <Icon name="arrowUpRight" size={15} />
                </a>
              ) : null}
            </div>
          </header>

          {/* ── Preview, flush with the card ──────────────────────── */}
          <div className="border-t border-border">
            <ShareFilePreview
              mode={mode}
              name={share.file.name}
              url={url}
              contentType={share.file.contentType}
            />
          </div>

          {/* ── Provenance, one line ──────────────────────────────── */}
          <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border bg-muted/30 px-5 py-2.5 sm:px-6">
            <p className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <Icon name="shield" size={11.5} className="shrink-0" />
              No account needed · The sender can revoke this link anytime
            </p>
            <Link
              href="/"
              className="text-[11.5px] font-medium text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              Shared via SSC Insight
            </Link>
          </footer>
        </div>
      </section>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center bg-secondary/40 px-4 py-10 sm:px-6">
      {/* Faint top glow so the card sits on something, not nowhere. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(48rem_18rem_at_50%_-6rem,color-mix(in_oklab,var(--primary)_8%,transparent),transparent)]"
      />
      <div className="relative flex w-full justify-center">{children}</div>
    </main>
  );
}

function StatusCard({ title, body }: { title: string; body: string }) {
  return (
    <section aria-labelledby="share-status" className="w-full max-w-[400px]">
      <div className={CARD}>
        <div aria-hidden="true" className="h-0.5 bg-border" />

        <div className="flex flex-col items-center px-6 py-8 text-center">
          <span className="grid size-11 place-items-center rounded-full border border-border bg-muted/50 text-muted-foreground">
            <Icon name="lock" size={17} />
          </span>

          <h1
            id="share-status"
            className="mt-4 font-serif text-lg font-semibold tracking-[-0.01em] text-foreground"
          >
            {title}
          </h1>

          <p className="mt-1.5 max-w-[36ch] text-[13px] leading-5 text-muted-foreground">
            {body}
          </p>

          <Link href="/" className={`${BTN_PRIMARY} mt-5 w-full`}>
            Go to SSC Insight
          </Link>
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
