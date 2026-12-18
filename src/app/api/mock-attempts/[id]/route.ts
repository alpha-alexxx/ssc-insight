import { readBody, RequestError } from "@/platform/http/server-http";
import { attemptIdSchema } from "@/features/attempts/contracts";
import { removeAttempt, replaceAttempt } from "@/features/attempts/server";
import { getAttempt } from "@/features/attempts/server/attempt-repository";
import { defineRoute } from "@/platform/route-handler";
import { audit } from "@/platform/audit";

export const runtime = "nodejs";

export const GET = defineRoute<{ id: string }>({ kind: "read" }, async ({ params, user }) => {
  const attempt = await getAttempt(user.id, attemptIdSchema.parse(params.id));
  return { data: attempt, cache: { maxAgeSec: 0, swrSec: 2 } };
});

export const PUT = defineRoute<{ id: string }>(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("mock.update", userId, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, params, user, startedAt }) => {
    const body = await readBody(request);
    const attempt = await replaceAttempt(user.id, params.id, body);
    audit("mock.update", user.id, {
      sid: attempt.id,
      ms: Date.now() - startedAt,
      meta: { type: attempt.type },
    });
    return { data: attempt };
  },
);

export const DELETE = defineRoute<{ id: string }>(
  {
    kind: "write",
    onError: (error, userId, startedAt) => {
      audit("mock.delete", userId, {
        outcome: error instanceof RequestError && error.status === 429 ? "denied" : "error",
        ms: Date.now() - startedAt,
      });
    },
  },
  async ({ request, params, user, startedAt }) => {
    await readBody(request); // CSRF/size checks happen while draining the body
    const result = await removeAttempt(user.id, params.id);
    audit("mock.delete", user.id, { sid: result.id, ms: Date.now() - startedAt });
    return { data: result };
  },
);
