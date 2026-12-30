import { defineRoute } from "@/platform/route-handler";
import { RequestError } from "@/platform/http/server-http";
import { getRun } from "workflow/api";
import { NDJSON_HEADERS } from "@/features/ai/ndjson";
import { getOwnedRun } from "@/features/ai/run-repository";
import { parseRunBatch, type AiRunWireEvent } from "@/features/ai/runs";

export const runtime = "nodejs";
export const maxDuration = 300;

const encoder = new TextEncoder();
const PING_MS = 15_000;

/** Owner-scoped NDJSON stream over the durable workflow stream. Disconnecting
 * only cancels this reader; the workflow and provider step keep running. */
export const GET = defineRoute<{ id: string }>(
  { kind: "read", rateLimit: false },
  async ({ request, user, params }) => {
    const { id } = await params;
    const row = await getOwnedRun(user.id, id);
    if (!row) throw new RequestError("Run not found", 404);
    const afterParam = new URL(request.url).searchParams.get("after");
    const parsedAfter = afterParam && /^\d+$/.test(afterParam) ? Number(afterParam) : 0;
    const after = Number.isSafeInteger(parsedAfter) ? parsedAfter : 0;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let reader: ReadableStreamDefaultReader<unknown> | null = null;
        const write = (event: Record<string, unknown>) => {
          if (closed) return;
          try {
            controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
          } catch {
            closed = true;
          }
        };
        const heartbeat = setInterval(() => write({ type: "ping" }), PING_MS);
        const onAbort = () => {
          closed = true;
          void reader?.cancel().catch(() => undefined);
        };
        request.signal.addEventListener("abort", onAbort, { once: true });
        try {
          write({ type: "status", runId: row.id, status: row.status, stage: row.stage });

          if (row.status === "completed" && row.result != null) {
            write({ type: "result", data: row.result });
            write({ type: "end", status: row.status });
            return;
          }
          if (row.status === "failed" || row.status === "cancelled" || row.status === "expired") {
            write({
              type: "error",
              code: row.errorCode ?? "AI_PROVIDER_ERROR",
              message: row.errorMessage ?? "The AI run ended before producing a result.",
            });
            write({ type: "end", status: row.status });
            return;
          }
          if (!row.workflowRunId) {
            write({ type: "end", status: row.status, retryable: true });
            return;
          }

          try {
            const run = getRun(row.workflowRunId);
            const readable = run.getReadable<string>({ startIndex: after });
            reader = readable.getReader() as ReadableStreamDefaultReader<unknown>;
            let chunkIndex = after;
            while (!closed) {
              const { done, value } = await reader.read();
              if (done || closed) break;
              const events = typeof value === "string" ? parseRunBatch(value) : null;
              const cursor = chunkIndex + 1;
              if (events) {
                for (const event of events as AiRunWireEvent[]) {
                  write({ ...event, cursor });
                }
              }
              chunkIndex += 1;
            }
            reader.releaseLock();
            reader = null;
          } catch {
            // The workflow stream can be unavailable locally or after its
            // storage expired. Fall back to the authoritative row snapshot.
          }

          if (closed) return;
          const latest = await getOwnedRun(user.id, row.id);
          if (!latest) return;
          if (latest.status === "completed" && latest.result != null) {
            write({ type: "result", data: latest.result });
            write({ type: "end", status: "completed" });
          } else if (
            latest.status === "failed" ||
            latest.status === "cancelled" ||
            latest.status === "expired"
          ) {
            write({
              type: "error",
              code: latest.errorCode ?? "AI_PROVIDER_ERROR",
              message: latest.errorMessage ?? "The AI run ended before producing a result.",
            });
            write({ type: "end", status: latest.status });
          } else {
            write({ type: "status", runId: latest.id, status: latest.status, stage: latest.stage });
            write({ type: "end", status: latest.status });
          }
        } finally {
          clearInterval(heartbeat);
          request.signal.removeEventListener("abort", onAbort);
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // Already closed.
            }
          }
        }
      },
      cancel() {
        // Closing the browser stream is a detach, never a run cancellation.
      },
    });

    return new Response(stream, { status: 200, headers: NDJSON_HEADERS });
  },
);
