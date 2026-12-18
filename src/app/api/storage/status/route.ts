import { ok } from "@/platform/http/server-http";
import { defineRoute } from "@/platform/route-handler";
import { database } from "@/platform/db";
import { storageConfig } from "@/features/storage/server";
import { probeStorage } from "@/features/storage/server";

export const runtime = "nodejs";
export const maxDuration = 30;

/**
 * The `/storage` connection indicator's one endpoint.
 *
 * Deliberately a READ and deliberately not cached: the whole value of the
 * indicator is that it reports the state of the bucket *now*, so a stale answer
 * would be worse than no answer. The probe is a single signed HEAD, which is
 * cheap enough to run on demand and on a modest interval.
 *
 * It never reports `unconfigured` as a failure — that is a normal state of a
 * deployment, and the page already renders it as an honest panel.
 */
export const GET = defineRoute({ kind: "read" }, async ({ user }) => {
  const config = storageConfig();

  // Probing a real object when one exists exercises the same read path a
  // preview takes; a brand-new account falls back to an absent key inside its
  // own prefix, which still proves signing, authorisation and routing.
  let existingKey: string | null = null;
  if (config.enabled) {
    const row = await database().cloudFile.findFirst({
      where: { userId: user.id, deletedAt: null },
      select: { objectKey: true },
      orderBy: { createdAt: "desc" },
    });
    existingKey = row?.objectKey ?? null;
  }

  const status = await probeStorage({ userId: user.id, existingKey });
  return ok(status);
});
