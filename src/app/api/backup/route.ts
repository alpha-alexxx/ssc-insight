import {
  BACKUP_REQUEST_MAX_BYTES,
  BACKUP_MAX_BYTES,
  BackupError,
  parseImportRequest,
} from "@/features/backup/backup-plan";
import {
  exportBackup,
  importBackup,
  invalidateSettings,
} from "@/features/backup/server/backup-repository";
import { ok, privateHeaders, readBody, RequestError } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";
import { exportJournal } from "@/features/journal/service";
import { publishWorkspaceActivity } from "@/features/workspace/notifications";

export const runtime = "nodejs";
export const maxDuration = 60;

export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  const backup = await exportBackup(user.id);
  const includeJournal =
    request.nextUrl.searchParams.get("includeJournal") === "true" &&
    request.nextUrl.searchParams.get("format") !== "csv";
  if (includeJournal) {
    backup.journal = await exportJournal(user.id);
    backup.warnings.push(
      "Journal entries are readable in this JSON file. Sealed letters remain encrypted and require this deployment\u2019s retained journal keys.",
    );
  }
  const date = new Date().toISOString().slice(0, 10);
  if (new URL(request.url).searchParams.get("format") === "csv") {
    const quote = (s: unknown) => {
      const text = String(s ?? "");
      return `"${(/^[=+@\-\t\r]/.test(text) ? "'" : "") + text.replaceAll('"', '""')}"`;
    };
    const rows = [
      [
        "Mock",
        "Platform",
        "Completed at",
        "Type",
        "Exam",
        "Tier",
        "Subject",
        "Questions",
        "Correct",
        "Incorrect",
        "Score override",
        "Seconds",
        "Overall score override",
        "Overall seconds",
        "Rank",
        "Participants",
        "Percentile",
        "Notes",
      ],
      ...backup.attempts.flatMap((a) =>
        a.subjects.map((s) => [
          a.name,
          a.platform,
          a.completedAt,
          a.type,
          a.examId,
          a.tierId,
          s.subjectId,
          s.questions,
          s.correct,
          s.incorrect,
          s.scoreOverride,
          s.timeSeconds,
          a.scoreOverride,
          a.overallTimeSeconds,
          a.rank,
          a.participants,
          a.percentile,
          a.notes,
        ]),
      ),
    ];
    return new Response(rows.map((r) => r.map(quote).join(",")).join("\r\n"), {
      headers: {
        ...privateHeaders,
        "Content-Type": "text/csv",
        "Content-Disposition": `attachment; filename="ssc-insight-export-${date}.csv"`,
      },
    });
  }
  const json = JSON.stringify(backup, null, 2);
  if (includeJournal && Buffer.byteLength(json, "utf8") > BACKUP_MAX_BYTES)
    throw new RequestError(
      "This journal-inclusive backup exceeds the 4 MB import limit. Export tracker data separately; your journal remains saved in your account.",
      413,
    );
  return new Response(json, {
    headers: {
      ...privateHeaders,
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="ssc-insight-backup-${date}.json"`,
    },
  });
});

export const POST = defineRoute(
  { kind: "write" },
  async ({ request, user, startedAt, requestId }) => {
    const body = await readBody(request, BACKUP_REQUEST_MAX_BYTES);
    let parsed: ReturnType<typeof parseImportRequest>;
    try {
      parsed = parseImportRequest(body);
    } catch (error) {
      if (error instanceof BackupError) throw new RequestError(error.message, 400);
      throw error;
    }
    let result: Awaited<ReturnType<typeof importBackup>>;
    try {
      result = await importBackup(user.id, parsed.backup, parsed.options);
    } catch (error) {
      if (!parsed.options.preview) {
        await publishWorkspaceActivity(user.id, {
          sourceKey: `backup-import:${requestId}`,
          kind: "backup",
          outcome: "error",
          title: "Backup import failed",
          detail: "The backup was not fully applied. Review the file and try again.",
          href: "/settings?section=data",
        });
      }
      throw error;
    }
    if (!parsed.options.preview) {
      await publishWorkspaceActivity(user.id, {
        sourceKey: `backup-import:${requestId}`,
        kind: "backup",
        outcome: "success",
        title: "Backup import completed",
        detail:
          parsed.options.mode === "replace"
            ? "Your workspace was replaced from the selected backup."
            : "The selected backup was merged into your workspace.",
        href: "/settings?section=data",
      });
    }
    // Import may have changed TrackerSettings; drop the cached row so the
    // next /api/settings read reflects the new target.
    if (!parsed.options.preview) invalidateSettings(user.id);
    audit("backup.import", user.id, {
      ms: Date.now() - startedAt,
      meta: {
        mode: parsed.options.mode,
        preview: parsed.options.preview ? 1 : 0,
      },
    });
    if (parsed.options.legacyRequest && parsed.options.preview)
      return ok({
        ...result,
        total: "total" in result ? result.total : undefined,
        newRecords: "importable" in result ? result.importable : undefined,
        duplicates: "skippedDuplicates" in result ? result.skippedDuplicates : undefined,
      });
    return { data: result };
  },
);
