import type { JournalContent } from "@/features/journal/core";
export type SaveState = {
  status: "saved" | "unsaved" | "saving" | "error" | "conflict";
  dirty: boolean;
  version: number;
  error: string;
};
/** A single writer; editing during an in-flight save never replaces the newer draft. */
export class JournalSaveQueue<T = JournalContent> {
  private current: T;
  private saved: string;
  private running: Promise<boolean> | null = null;
  private listeners = new Set<() => void>();
  private state: SaveState;
  constructor(
    initial: T,
    version: number,
    private write: (content: T, version: number) => Promise<{ version: number } | null>,
  ) {
    this.current = initial;
    this.saved = JSON.stringify(initial);
    this.state = { status: "saved", dirty: false, version, error: "" };
  }
  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  private update(next: Partial<SaveState>) {
    this.state = { ...this.state, ...next };
    this.listeners.forEach((fn) => fn());
  }
  edit(content: T) {
    this.current = content;
    const dirty = JSON.stringify(content) !== this.saved || this.running !== null;
    this.update({
      dirty,
      status:
        this.state.status === "conflict"
          ? "conflict"
          : this.running
            ? "saving"
            : dirty
              ? "unsaved"
              : "saved",
      error: this.state.status === "conflict" ? this.state.error : "",
    });
  }
  flush = (): Promise<boolean> => {
    if (this.running) return this.running;
    if (this.state.status === "conflict") return Promise.resolve(false);
    this.running = this.run().finally(() => {
      this.running = null;
    });
    return this.running;
  };
  private async run() {
    while (JSON.stringify(this.current) !== this.saved) {
      const content = { ...this.current },
        serialized = JSON.stringify(content);
      this.update({ status: "saving", error: "" });
      try {
        const entry = await this.write(content, this.state.version);
        this.saved = serialized;
        const dirty = JSON.stringify(this.current) !== this.saved;
        this.update({
          version: entry?.version ?? this.state.version,
          dirty,
          status: dirty ? "unsaved" : "saved",
        });
      } catch (error) {
        const conflict =
          !!error && typeof error === "object" && "status" in error && error.status === 409;
        this.update({
          status: conflict ? "conflict" : "error",
          dirty: true,
          error: conflict
            ? "A newer saved version exists. Your draft is kept here. Copy it before reloading."
            : "Your changes are not saved. Check your connection, then retry.",
        });
        return false;
      }
    }
    return true;
  }
}
