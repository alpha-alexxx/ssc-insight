import * as React from "react";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { Icon } from "@/components/ui/icon";
import { Popover } from "@/components/ui/popover";
import { ThemeStyleProvider, useThemePrefs } from "@/components/ui/theme-style-provider";
import { UsageLimits } from "@/components/ui/usage-limits";
import { UsageMeter } from "@/components/ui/usage-meter";
import { TodoSchedulePicker } from "@/features/ai/client/todo-schedule-picker";
import { summarizeAttachmentReadiness } from "@/features/ai/attachments";
import {
  PromptComposer,
  type PromptComposerCommand,
  type PromptComposerModePicker,
} from "@/features/ai/client/prompt-composer";
import type { TodoWindow } from "@/features/tasks/client/ai-composer";

type Mode = "chat" | "todos" | "mock";
type FixtureAttachment = {
  id: string;
  name: string;
  size: number;
  status: "ready" | "uploading" | "error";
  error?: string;
  dataUrl?: string;
};

type Scenario = {
  id: string;
  title: string;
  note: string;
  text?: string;
  attachments?: "ready" | "pending" | "failed" | "mixed";
  mode?: Mode;
  streaming?: boolean;
  dark?: boolean;
  beam?: boolean;
  topStrip?: boolean;
};

const image = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#dceee3"/><rect x="20" y="22" width="280" height="136" rx="12" fill="#fff"/><path d="m42 120 68-56 52 40 43-33 73 49" fill="none" stroke="#376c4d" stroke-width="10"/><circle cx="236" cy="57" r="16" fill="#6e9e7f"/></svg>`,
)}`;
const readyImage = {
  id: "review-ready",
  name: "algebra-notes.png",
  size: 248_000,
  status: "ready" as const,
  dataUrl: image,
};
const pendingImage = {
  id: "review-pending",
  name: "reading-upload.png",
  size: 128_000,
  status: "uploading" as const,
};
const failedImage = {
  id: "review-failed",
  name: "damaged-scan.png",
  size: 90_000,
  status: "error" as const,
  error: "Upload failed. This is a synthetic error; no upload was attempted.",
};
const MAX_PROMPT_CHARS = 4000;
const MODE_META = {
  chat: { label: "Chat", icon: "chat" as const, scopeSummary: "No extra settings" },
  todos: {
    label: "Plan Todo",
    icon: "listChecks" as const,
    scopeSummary: "Reusable study-plan tasks; requires a date window.",
  },
  mock: { label: "Add Mock", icon: "quant" as const, scopeSummary: "No extra setup" },
} satisfies Record<
  Mode,
  { label: string; icon: "chat" | "listChecks" | "quant"; scopeSummary: string }
>;
const scenarios: Scenario[] = [
  {
    id: "chat-default",
    title: "Production · empty/default Chat",
    note: "Real usageOnly meter, disabled Send and no Chat clear action.",
  },
  {
    id: "chat-ready",
    title: "Production · typed text + ready image",
    note: "Synthetic ready evidence; the exact submission callback is recorded in memory.",
    text: "Summarise this algebra question and identify the next revision step.",
    attachments: "ready",
    topStrip: true,
  },
  {
    id: "chat-pending",
    title: "Production · pending blocks Send",
    note: "Text stays editable; this deterministic pending chip never becomes a fake success.",
    text: "Wait for this file, but allow me to revise this sentence meanwhile.",
    attachments: "pending",
  },
  {
    id: "chat-mixed",
    title: "Production · ready + failed",
    note: "Native failed-file disclosure stays visible while the host permits ready-evidence Send.",
    text: "Use the readable image and explain the failed image exclusion.",
    attachments: "mixed",
  },
  {
    id: "chat-failed",
    title: "Production · failed attachment only",
    note: "Synthetic failed-only host gate. Real failed-file disclosure, editable text and in-memory retry/remove.",
    attachments: "failed",
  },
  {
    id: "chat-overlimit",
    title: "Production · over-length draft",
    note: "Current Chat 4,000-character maximum; no truncation and the editable draft survives.",
    text: `Revision priorities for my next mock: ${"word ".repeat(801)}end.`,
  },
  {
    id: "commands",
    title: "Production · current Ask command configuration",
    note: "Real slash query, shared pointer options, keyboard merge, @ and Cloud Storage opener.",
    text: "/",
  },
  {
    id: "streaming",
    title: "Production · streaming Stop",
    note: "The real status prop replaces Send with Stop; only an in-memory Stop callback is recorded.",
    streaming: true,
  },
  {
    id: "todo",
    title: "Production · Todo range",
    note: "Real TodoSchedulePicker. Apply changes only a synthetic range; no task is generated or saved.",
    text: "Plan an algebra revision week",
    mode: "todos",
  },
  {
    id: "mock",
    title: "Production · Mock mode and real clear",
    note: "The real modePicker object renders Clear only for a tool. No invented setup fields.",
    text: "Create a CGL algebra mock",
    mode: "mock",
  },
  {
    id: "dark",
    title: "Production · dark palette with image",
    note: "The real ThemeStyleProvider changes the palette; no alternative composer is rendered.",
    text: "Review this image in a representative dark palette.",
    attachments: "ready",
    dark: true,
  },
  {
    id: "reduced-beam",
    title: "Production · reduced motion + static outer ring",
    note: "borderBeam is a boolean here, proving the real AgentComposer seam. useComposerBeam is external.",
    text: "Static outer border under reduced motion; the external animated hook is outside this test.",
    beam: true,
  },
];

function attachmentItems(kind?: Scenario["attachments"]) {
  if (kind === "ready") return [readyImage];
  if (kind === "mixed") return [readyImage, failedImage];
  if (kind === "pending") return [pendingImage, readyImage];
  if (kind === "failed") return [failedImage];
  return [];
}

/** Owned review-only frame: one frame scroller, with the real dock seam. */
function ProductionFrame({ children }: { children: React.ReactNode }) {
  return (
    <div data-ask-frame className="flex h-full min-h-0 flex-col overflow-hidden bg-background">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-16 pt-[53px] sm:px-6">
        <div className="mx-auto flex min-h-full w-full max-w-3xl items-center py-4">{children}</div>
      </div>
    </div>
  );
}

/** Real current Ask command ownership, with side effects reduced to host state/events. */
function ProductionComposerHost({ scenario }: { scenario: Scenario }) {
  const hostRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    // The real measure() lookup is [data-composer-dock]. Keep its integration
    // bridge in this owned host, never in the source or the synthetic R1 clone.
    hostRef.current
      ?.querySelector("[data-agent-composer-dock]")
      ?.setAttribute("data-composer-dock", "");
  }, []);
  const [text, setText] = React.useState(scenario.text ?? "");
  const [events, setEvents] = React.useState<string[]>([]);
  const [notice, setNotice] = React.useState("");
  const [, setDraft] = React.useState("");
  const [attachments, setAttachments] = React.useState<FixtureAttachment[]>(() =>
    attachmentItems(scenario.attachments),
  );
  const [mode, setMode] = React.useState<Mode>(scenario.mode ?? "chat");
  const [range, setRange] = React.useState<TodoWindow>({ date: "", endDate: "" });
  const readiness = summarizeAttachmentReadiness(attachments);
  const atLimit = text.length > MAX_PROMPT_CHARS;
  const disabledReason = readiness.pending
    ? "Wait for each file to finish uploading, or remove it before sending."
    : atLimit
      ? "Shorten this prompt to send it."
      : undefined;
  const canSend = Boolean(text.trim()) || (mode !== "todos" && readiness.ready > 0);
  const record = React.useCallback((detail: string) => {
    setEvents((current) => [...current.slice(-11), detail]);
  }, []);
  const goToChat = () => {
    setMode("chat");
    setAttachments([]);
    setNotice("Synthetic host cleared evidence; Ask host approval/abort is outside this review.");
  };
  const selectMode = (next: Mode) => {
    record(`mode:${next === "todos" ? "plan-todo" : next === "mock" ? "add-mock" : "chat"}`);
    if (next === "chat") return goToChat();
    setDraft(text);
    setMode(next);
    setNotice("Synthetic test-only draft memory before keyboard promotion; no storage or backend.");
  };
  const commands: readonly PromptComposerCommand[] = [
    {
      id: "plan-todo",
      label: "Plan Todo",
      description: "Turn your prompt into tasks with a date range.",
      compatibility: { evidence: [], rejection: "Plan Todo accepts no files" },
      scopeSummary: MODE_META.todos.scopeSummary,
      keywords: ["plan", "todo", "task", "date"],
      icon: <Icon name="listChecks" size={15} active={mode === "todos"} />,
      onSelect: () => {
        selectMode("todos");
        setText("");
      },
    },
    {
      id: "add-mock",
      label: "Add Mock",
      description: "Read a scorecard or screenshots into an editable mock draft.",
      compatibility: { evidence: ["image"], boost: 2 },
      scopeSummary: MODE_META.mock.scopeSummary,
      keywords: ["mock", "score", "scorecard", "add", "log", "arrange"],
      icon: <Icon name="quant" size={15} tone="success" active={mode === "mock"} />,
      onSelect: () => selectMode("mock"),
    },
    {
      id: "chat",
      label: "Chat",
      description: "Ask your study coach with the current tracker context.",
      compatibility: { evidence: ["image"] },
      scopeSummary: MODE_META.chat.scopeSummary,
      icon: <Icon name="chat" size={15} />,
      onSelect: () => selectMode("chat"),
    },
  ];
  const evidenceSummary = {
    readyEvidence: readiness.readyEvidence,
    readyCount: readiness.ready,
    pendingCount: readiness.pending,
    failedCount: readiness.failed,
  };
  const modePicker: PromptComposerModePicker = {
    label: MODE_META[mode].label,
    commandId: mode === "todos" ? "plan-todo" : mode === "mock" ? "add-mock" : "chat",
    icon: (
      <Icon name={MODE_META[mode].icon} size={14} tone={mode === "mock" ? "success" : undefined} />
    ),
    scopeSummary: MODE_META[mode].scopeSummary,
    onClear: mode === "chat" ? undefined : () => selectMode("chat"),
  };
  const attachmentsSlot = attachments.map((item) => (
    <AttachmentChip
      key={item.id}
      name={item.name}
      size={item.size}
      status={item.status}
      error={item.error}
      previewUrl={"dataUrl" in item ? item.dataUrl : undefined}
      onRemove={() => {
        setAttachments((current) => current.filter((attachment) => attachment.id !== item.id));
        record(`remove:${item.id}`);
      }}
      onRetry={() => record(`retry:${item.id}`)}
    />
  ));
  return (
    <div ref={hostRef} className="-mx-4 min-[720px]:-mx-5" data-production-host={scenario.id}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pb-2 min-[720px]:px-5">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.13em] text-tx-secondary">
          {scenario.title}
        </p>
        <span className="text-xs leading-5 text-tx-secondary">{scenario.note}</span>
      </div>
      <div className="h-[min(760px,100svh)] border-y border-border">
        <ProductionFrame>
          <PromptComposer
            expandable
            borderBeam={scenario.beam}
            placement="docked"
            value={text}
            onValueChange={setText}
            maxLength={MAX_PROMPT_CHARS}
            status={scenario.streaming ? "streaming" : "ready"}
            onStop={() => record("stop")}
            onSubmit={(value) => {
              if (attachments.length && readiness.ready === 0) {
                record("blocked-submit:no-ready-evidence");
                return;
              }
              if (readiness.failed) {
                const message = `${readiness.failed} failed attachment excluded; ready evidence only.`;
                setNotice(message);
                record(`disclosure:${message}`);
              }
              record(`submit:${value}`);
            }}
            // Synthetic review gate: a failed-only payload is not submitted, even if text is present.
            canSend={canSend && (attachments.length === 0 || readiness.ready > 0)}
            attachmentReadiness={readiness}
            evidenceSummary={evidenceSummary}
            commands={commands}
            modePicker={modePicker}
            disabledReason={disabledReason}
            scope={
              mode === "todos" ? (
                <TodoSchedulePicker
                  value={range}
                  onValueChange={(next) => {
                    setRange(next);
                    record(`range:${next.date}/${next.endDate}`);
                  }}
                />
              ) : undefined
            }
            cloudEnabled={mode !== "todos"}
            onOpenCloud={mode !== "todos" ? () => record("open-cloud") : undefined}
            onFilesSelected={
              mode !== "todos" ? (files) => record(`local-files:${files.length}`) : undefined
            }
            attachments={attachmentsSlot.length ? attachmentsSlot : undefined}
            usageOnly={
              scenario.topStrip ? undefined : (
                <UsageMeter
                  used={420}
                  variant="ring"
                  limit={128000}
                  unit="tokens"
                  label="Context window"
                />
              )
            }

            stripTrailing={
              scenario.topStrip ? (
                <Popover
                  label="Context window and plan limits"
                  trigger={
                    <button
                      type="button"
                      aria-label="Open context window and plan limits"
                      className="rounded-md text-muted-foreground"
                    >
                      <UsageMeter
                        used={42000}
                        limit={128000}
                        unit="tokens"
                        label="Context window"
                        variant="ring"
                      />
                    </button>
                  }
                >
                  <UsageLimits
                    context={{
                      limit: 128000,
                      parts: [{ id: "tracker", label: "Synthetic tracker estimate", tokens: 6000 }],
                    }}
                    plan="Synthetic shared-key review"
                    limits={[{ id: "requests", label: "Requests today", used: 6, limit: 50 }]}
                  />
                </Popover>
              ) : undefined
            }
            ariaLabel="Message"
            placeholder={
              mode === "todos"
                ? "Describe the study plan…"
                : "Ask the agent, / for commands, @ for files"
            }
            className="w-full"
          />
        </ProductionFrame>
      </div>
      <output
        className="sr-only"
        aria-label={`${scenario.id} host events`}
        data-production-events={scenario.id}
      >
        {events.join("\n")}
      </output>
      {notice ? (
        <p
          role="status"
          data-production-notice
          className="px-4 pt-2 text-xs text-tx-secondary min-[720px]:px-5"
        >
          {notice}
        </p>
      ) : null}
    </div>
  );
}

function ProductionTheme({ dark, children }: { dark: boolean; children: React.ReactNode }) {
  const frame = React.useRef<HTMLDivElement>(null);
  const { setMode, setTheme } = useThemePrefs();
  React.useEffect(() => {
    const element = frame.current;
    if (!element) return;
    // The parent is a document-scoped real provider. Apply its real public
    // setters to whichever isolated review scene currently enters the viewport.
    // This avoids competing per-scene preference effects in the one document.
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.4) return;
        setMode(dark ? "dark" : "light");
        setTheme(dark ? "lime" : "graphite");
      },
      { threshold: [0.4] },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [dark, setMode, setTheme]);
  return <div ref={frame}>{children}</div>;
}

export function ProductionComposerGallery() {
  return (
    <section id="ask-production" className="scroll-mt-0">
      <div className="mb-4 max-w-3xl px-1">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.13em] text-tx-secondary">
          Ask · real production PromptComposer · local integration review
        </p>
        <p className="mt-2 text-sm leading-relaxed text-tx-secondary">
          Shared production component only. Host state, files and events are synthetic; the real
          /ask route, authentication, providers, database, storage, network and host orchestration
          are outside this review.
        </p>
      </div>
      {scenarios.map((scenario) => (
        <ThemeStyleProvider key={scenario.id}>
          <ProductionTheme dark={Boolean(scenario.dark)}>
            <ProductionComposerHost scenario={scenario} />
          </ProductionTheme>
        </ThemeStyleProvider>
      ))}
    </section>
  );
}
