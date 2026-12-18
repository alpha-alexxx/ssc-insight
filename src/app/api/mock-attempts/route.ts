import { readBody, RequestError } from "@/platform/http/server-http";
import { createAttempt } from "@/features/attempts/server";
import { loadExamContext } from "@/platform/exam-settings";
import {
  attemptFiltersFrom,
  loadAttemptList,
  loadAttemptPage,
  parseAttemptListQuery,
} from "@/features/attempts/server/read-attempts";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";

export const runtime = "nodejs";

/**
 * The reads live in src/platform/services/attempts.ts so this handler and the
 * /history, /compare, /calendar, /dashboard and /plan pages share one
 * implementation — scope, ownership and the trash filter cannot diverge.
 */
export const GET = defineRoute({ kind: "read" }, async ({ request, user }) => {
  const list = parseAttemptListQuery(
    Object.fromEntries(new URL(request.url).searchParams.entries()),
  );
  const ctx = await loadExamContext(user.id);
  const filters = attemptFiltersFrom(list, ctx);

  if (list.page != null) {
    const data = await loadAttemptPage(user.id, filters, {
      page: list.page,
      pageSize: list.pageSize ?? 10,
      sort: list.sort ?? "date",
      dir: list.dir ?? "desc",
      withStats: list.stats === "1",
    });
    return { data, cache: { maxAgeSec: 0, swrSec: 2 } };
  }

  const { items, truncated } = await loadAttemptList(user.id, filters);
  const headers: Record<string, string> = {};
  if (truncated) {
    headers["X-List-Truncated"] = "true";
    headers["X-List-Max"] = "50";
  }
  return { data: items, cache: { maxAgeSec: 0, swrSec: 2 }, headers };
});

export const POST = defineRoute(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("mock.create", userId, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, user, startedAt }) => {
    const body = await readBody(request);
    const attempt = await createAttempt(user.id, body);
    audit("mock.create", user.id, {
      sid: attempt.id,
      ms: Date.now() - startedAt,
      meta: {
        type: attempt.type,
        platform: attempt.platform,
        exam: attempt.examId,
        tier: attempt.tierId,
      },
    });
    return { data: attempt, status: 201 };
  },
);
