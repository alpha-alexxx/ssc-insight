"use client";

import Link from "next/link";
import { Float } from "@/components/float";
import { Icon } from "@/components/ui/icon";
type BackgroundOperation = {
  label: string;
  status: "running" | "ready";
  result?: { kind: "result"; value: unknown } | { kind: "error"; message: string };
};

type AiBackgroundFloatState = {
  background: { current: BackgroundOperation | null; stop: () => void };
  chat: { streaming: boolean; stop: () => void };
};

export function AiBackgroundFloat({ ai }: { ai: AiBackgroundFloatState }) {
  const operation = ai.background.current;
  if (!operation && !ai.chat.streaming) return null;
  const completed = operation?.status === "ready";

  return (
    <Float
      label="Background AI run"
      live
      edgePeek={
        <span className="flex h-11 items-center gap-2 px-3 text-sm font-medium text-foreground">
          <Icon name="sparkles" size={15} />
          <span>{completed ? "AI ready" : "AI running"}</span>
        </span>
      }
      className="w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-3 text-foreground shadow-xl"
    >
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 items-start gap-2.5">
          <Icon name="sparkles" size={16} className="mt-0.5 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">
              {completed
                ? operation.result?.kind === "error"
                  ? "Schedule draft needs another try"
                  : "Schedule draft ready to review"
                : (operation?.label ?? "Study coach is responding")}
            </p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {completed
                ? "Your draft is still on this page. Return to Ask to review it."
                : "This run continues while you move around your workspace."}
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border/70 pt-2">
          <Link
            href="/ask"
            className="inline-flex min-h-10 items-center rounded-md border border-border px-3 text-sm font-medium text-foreground outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/45"
          >
            Open Ask
          </Link>
          {!completed ? (
            <button
              type="button"
              onClick={() => (operation ? ai.background.stop() : ai.chat.stop())}
              className="inline-flex min-h-10 items-center rounded-md bg-primary px-3 text-sm font-medium text-primary-foreground outline-none hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/45"
            >
              Stop
            </button>
          ) : null}
        </div>
      </div>
    </Float>
  );
}
