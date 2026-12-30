import { encodeRunBatch, type AiRunWireEvent } from "@/features/ai/runs";

/**
 * Coalesces provider deltas into workflow-stream chunks. Stage, result and
 * error events flush immediately; deltas wait for a short byte/event/time
 * threshold so a long answer costs tens of stream writes, not one per token.
 */
export class WorkflowStreamWriter {
  private buffer: AiRunWireEvent[] = [];
  private queue: Promise<void> = Promise.resolve();
  private timer: ReturnType<typeof setInterval> | null = null;
  private closed = false;

  constructor(
    private readonly writer: WritableStreamDefaultWriter<string>,
    private readonly flushMs = 350,
  ) {
    this.timer = setInterval(() => {
      if (this.buffer.length) void this.flush();
    }, this.flushMs);
    const timer = this.timer as unknown as { unref?: () => void };
    timer.unref?.();
  }

  push(event: AiRunWireEvent, immediate = false) {
    if (this.closed) return;
    this.buffer.push(event);
    const size = this.buffer.reduce((sum, item) => sum + JSON.stringify(item).length, 0);
    if (immediate || this.buffer.length >= 24 || size >= 2048) void this.flush();
  }

  flush(): Promise<void> {
    if (!this.buffer.length) return this.queue;
    const events = this.buffer;
    this.buffer = [];
    const chunk = encodeRunBatch(events);
    this.queue = this.queue.then(() => this.writer.write(chunk)).catch(() => undefined);
    return this.queue;
  }

  async close() {
    if (this.closed) return;
    this.closed = true;
    if (this.timer) clearInterval(this.timer);
    await this.flush();
    await this.writer.close().catch(() => undefined);
    try {
      this.writer.releaseLock();
    } catch {
      // A terminated client may already have released or closed the stream.
    }
  }
}
