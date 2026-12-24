"use client";

import * as React from "react";
import { AskView } from "@/app/(workspace)/ask/_ask/ask-view";
import { AttachmentChip } from "@/components/ui/attachment-chip";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { Icon } from "@/components/ui/icon";
import { PLANNING_DATE_PRESETS } from "@/features/tasks/client/ai-composer";

import {
  AiWorkspaceContext,
  type AiWorkspace,
  type ChatPhase,
} from "@/features/ai/client/ai-workspace-provider";
import type { AiStatus, ChatMessage } from "@/features/ai/client-types";
import {
  PromptComposer,
  type PromptComposerMode,
  type PromptComposerModePicker,
} from "@/features/ai/client/prompt-composer";
import type { StoredConversation } from "@/features/ai/conversations";
import { AppFrame } from "@/features/workspace/client/app-shell";
import { WorkspaceCommandPalette } from "@/features/workspace/client/workspace-command-palette";

function PaletteSet({ children }: { children: React.ReactNode }) {
  return <div className="space-y-10">{children}</div>;
}
function ModeSet({ children }: { children: React.ReactNode }) {
  return children;
}
function Section({
  title,
  note,
  children,
  full = false,
}: {
  title: string;
  note: string;
  children: React.ReactNode;
  full?: boolean;
}) {
  return (
    <section className={`mb-10 ${full ? "w-full" : ""}`}>
      <header className="mb-4">
        <h2 className="font-serif text-lg font-semibold">{title}</h2>
        <p className="mt-1 max-w-[80ch] text-xs leading-5 text-muted-foreground">{note}</p>
      </header>
      {children}
    </section>
  );
}
function Board({ children }: { children: React.ReactNode }) {
  return <div className="rounded-lg border border-border/70 bg-card">{children}</div>;
}

/** Static local fixtures. No user storage, credentials, provider or analytics is read. */
const conversations: StoredConversation[] = [
  {
    id: "synthetic-mock-review",
    title: "How should I review my last mock?",
    createdAt: "2026-08-01T10:00:00.000Z",
    updatedAt: "2026-08-01T10:00:00.000Z",
    messages: [
      {
        id: "synthetic-question",
        role: "user",
        content: "How should I review my last mock before attempting the next one?",
      },
      {
        id: "synthetic-answer",
        role: "assistant",
        content:
          "### Start with the decision, not the score\n\nUse your latest mock to find **repeatable mistakes**. A single low score is not enough evidence to change your whole plan.\n\n- **Accuracy:** separate knowledge gaps from rushed attempts.\n- **Timing:** note where you spent too long without gaining marks.\n- **Selection:** identify questions you should have skipped.\n\nFor the next session, redo missed questions without a timer. Explain each correct option aloud, then record one rule you can reuse.\n\n> Keep the review specific: one error pattern and one corrective drill are more useful than a long list of goals.",
      },
    ],
  },
  {
    id: "synthetic-reading-plan",
    title: "A calmer reading comprehension routine",
    createdAt: "2026-07-31T10:00:00.000Z",
    updatedAt: "2026-07-31T10:00:00.000Z",
    messages: [
      { id: "reading-question", role: "user", content: "Help me build an RC routine." },
      {
        id: "reading-answer",
        role: "assistant",
        content: "Begin with one passage, then review why every option is right or wrong.",
      },
    ],
  },
  {
    id: "synthetic-quant",
    title: "Percentage revision checklist",
    createdAt: "2026-07-30T10:00:00.000Z",
    updatedAt: "2026-07-30T10:00:00.000Z",
    messages: [{ id: "quant-question", role: "user", content: "Make a percentage checklist." }],
  },
];

const status: AiStatus = {
  enabled: true,
  state: "ready",
  source: "user",
  provider: "synthetic",
  protocol: "openai-responses",
  authMode: "bearer",
  model: "synthetic-review",
  usage: {
    day: "2026-08-01",
    requests: 4,
    tokens: 18_000,
    limits: { requests: 25, tokens: 250_000 },
    resetAt: "2026-08-02T00:00:00.000Z",
    retryAfterSeconds: 0,
  },
  credential: { visionEnabled: true } as AiStatus["credential"],
};
const noop = () => undefined;

const chatMode: PromptComposerMode = {
  id: "chat",
  label: "Chat",
  description: "Ask about your prep or record your work.",
  icon: <Icon name="chat" size={15} tone="current" />,
  onSelect: noop,
};
const chatModePicker = { activeId: "chat", modes: [chatMode] };

function useToolPreviewModePicker(
  id: "todos" | "mock",
  selected: boolean,
  onSelectedChange: React.Dispatch<React.SetStateAction<boolean>>,
) {
  const tool =
    id === "todos"
      ? { label: "Plan Todo", icon: <Icon name="listChecks" size={15} tone="current" /> }
      : { label: "Add Mock", icon: <Icon name="quant" size={15} tone="current" /> };
  return {
    activeId: selected ? id : "chat",
    modes: [
      { ...chatMode, onSelect: () => onSelectedChange(false) },
      { ...tool, id, onSelect: () => onSelectedChange(true) },
    ],
    onClear: selected ? () => onSelectedChange(false) : undefined,
  } satisfies PromptComposerModePicker;
}

function SyntheticWorkspace({
  children,
  empty = false,
  phase = null,
}: {
  children: (value: AiWorkspace) => React.ReactNode;
  empty?: boolean;
  phase?: ChatPhase | null;
}) {
  const real = React.useContext(AiWorkspaceContext);
  if (!real) throw new Error("AskGallery requires the app's AiWorkspaceProvider.");
  const [history, setHistory] = React.useState(empty ? [] : conversations);
  const [activeId, setActiveId] = React.useState(empty ? null : conversations[0].id);
  const [stopped, setStopped] = React.useState(false);
  const active = history.find((chat) => chat.id === activeId);
  const [draftMessages, setDraftMessages] = React.useState<ChatMessage[]>([]);
  const [events, record] = React.useReducer(
    (entries: string[], entry: string) => [...entries, entry],
    [],
  );
  if (!real) throw new Error("AskGallery requires the app's AiWorkspaceProvider.");
  const messages: ChatMessage[] = draftMessages.length
    ? draftMessages
    : phase
      ? [
          ...conversations[0].messages,
          {
            id: "synthetic-stream",
            role: "assistant",
            content:
              phase === "writing" ? "I’m organizing your review into three useful checks." : "",
          },
        ]
      : (active?.messages ?? []);
  const historyApi: AiWorkspace["chat"]["history"] = {
    ...real.chat.history,
    conversations: history,
    activeId,
    select: (id) => {
      const selected = history.find((chat) => chat.id === id);
      setActiveId(id);
      setDraftMessages(selected?.messages ?? []);
      record(`select:${id}`);
    },
    newChat: () => {
      setActiveId(null);
      setDraftMessages([]);
      record("new");
    },
    remove: (id) => {
      setHistory((current) => current.filter((chat) => chat.id !== id));
      record(`delete:${id}`);
    },
    rename: (id, title) => {
      setHistory((current) => current.map((chat) => (chat.id === id ? { ...chat, title } : chat)));
      record(`rename:${id}:${title}`);
    },
  };
  const value: AiWorkspace = {
    ...real,
    aiStatus: status,
    chat: {
      ...real.chat,
      messages: phase ? messages : [...messages.slice(-2)],
      streaming: phase !== null && !stopped,
      phase: stopped ? null : phase,
      send: async (value) => {
        record(`send:${value}`);
        setDraftMessages([
          {
            id: "synthetic-answer",
            role: "assistant",
            content: `Review fixture received: ${value}`,
          },
        ]);
      },
      stop: () => {
        setStopped(true);
        record("stop");
      },
      clear: noop,
      retryLast: () => record("retry"),
      regenerateLast: () => record("regenerate"),
      editResend: (id, value) => {
        record(`edit:${id}:${value}`);
        return null;
      },
      updateAnswer: noop,
      history: historyApi,
    },
  };
  return (
    <div
      data-synthetic-events={events.join("|")}
      data-synthetic-conversation={`${activeId ?? "new"}:${messages.length}`}
      className="contents"
    >
      <AiWorkspaceContext.Provider value={value}>{children(value)}</AiWorkspaceContext.Provider>
    </div>
  );
}

function Shell({
  collapsed = false,
  phone = false,
  empty = false,
  phase = null,
  width = 390,
}: {
  collapsed?: boolean;
  phone?: boolean;
  empty?: boolean;
  phase?: ChatPhase | null;
  width?: number;
}) {
  const [searchOpen, setSearchOpen] = React.useState(false);
  return (
    <div
      className={`relative isolate h-[760px] overflow-hidden border border-border/70 bg-background [contain:layout] [transform:translateZ(0)] [&_.tonal-page]:!h-[760px] [&_.tonal-page]:!min-h-0 [&_.tonal-page>div:first-of-type]:!h-full [&_.tonal-page>div:first-of-type]:!min-h-0 ${phone ? "-mx-4 sm:mx-0" : "w-full"}`}
      style={phone ? { width: `min(${width}px, 100vw)` } : undefined}
    >
      <SyntheticWorkspace empty={empty} phase={phase}>
        {() => (
          <AppFrame
            view="ask"
            userName="Aarav Sharma"
            userEmail="review@example.invalid"
            userImage=""
            defaultSidebarOpen={!collapsed && !phone}
            onRouteIntent={noop}
            onAddMock={noop}
            onOpenSearch={() => setSearchOpen(true)}
            onShowHelp={noop}
          >
            <div className="workspace-content flex min-h-0 w-full flex-1 flex-col">
              <AskView firstName="Aarav" storageEnabled autoFocus={false} />
            </div>
          </AppFrame>
        )}
      </SyntheticWorkspace>
      <WorkspaceCommandPalette
        open={searchOpen}
        onOpenChange={setSearchOpen}
        aiEnabled
        onAddMock={noop}
        onOpenAi={noop}
        // Ask replaces the shared header pill with its own Search action.
        // Mirror that integration rather than adding a second standalone pill.
        trigger={<button type="button" aria-label="Search" className="hidden" />}
      />
      {phone ? (
        <span className="pointer-events-none absolute bottom-2 right-3 text-xs text-muted-foreground">
          Touch shell fixture
        </span>
      ) : null}
    </div>
  );
}

function Composer({ children }: { children?: React.ReactNode }) {
  return <SyntheticWorkspace empty>{() => children}</SyntheticWorkspace>;
}

function TodoComposer() {
  const [selected, setSelected] = React.useState(true);
  const [range, setRange] = React.useState<{ start: Date; end: Date } | null>(null);
  return (
    <Composer>
      <PromptComposer
        defaultValue="Help me prioritize these tasks."
        commands={[
          {
            id: "plan-todo",
            label: "Plan Todo",
            description: "Turn your prompt into tasks with a date range.",
            onSelect: () => setSelected(true),
          },
        ]}

        controls={
          selected ? (
            <DateRangePicker
              value={range}
              onValueChange={setRange}
              presets={PLANNING_DATE_PRESETS}
              locales="en-IN"
              placeholder="Plan dates"
              portal
              className="w-full min-w-0 max-w-full"
            />
          ) : undefined
        }

        modePicker={useToolPreviewModePicker("todos", selected, setSelected)}
        onSubmit={noop}
        autoFocus={false}
      />
    </Composer>
  );
}

function MockComposer() {
  const [selected, setSelected] = React.useState(true);
  return (
    <Composer>
      <PromptComposer
        defaultValue="Read this scorecard into a mock draft."
        accept="image/*"
        commands={[
          {
            id: "add-mock",
            label: "Add Mock",
            description: "Read a scorecard or screenshots into an editable mock draft.",
            onSelect: () => setSelected(true),
          },
        ]}

        attachments={
          <AttachmentChip
            name="synthetic-scorecard.png"
            type="image/png"
            previewUrl="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9cAAAAASUVORK5CYII="
            size={240_000}
            status="ready"
            onRemove={noop}
          />
        }
        onFilesSelected={noop}
        allowEmpty

        modePicker={useToolPreviewModePicker("mock", selected, setSelected)}
        onSubmit={noop}
        autoFocus={false}
      />
    </Composer>
  );
}

export function AskGallery() {
  return (
    <PaletteSet>
      <ModeSet>
        <Section
          full
          title="Ask / real workspace"
          note="The actual AppFrame and AskView with local synthetic AI state. Desktop: 17rem / zero sidebar, one 56px header, 45rem column."
        >
          <div className="space-y-6">
            <div data-testid="ask-desktop">
              <Shell />
            </div>
            <div data-testid="ask-sidebar-collapsed">
              <Shell collapsed />
            </div>
            <div data-testid="ask-sidebar-mobile">
              <Shell phone />
            </div>
            <div data-testid="ask-empty">
              <Shell empty />
            </div>
            <div data-testid="ask-empty-phone">
              <Shell empty phone />
            </div>
            <div data-testid="ask-phone-320">
              <Shell phone width={320} />
            </div>
            <div data-testid="ask-writing">
              <Shell phase="writing" />
            </div>
          </div>
        </Section>
        <Section
          title="Ask / composer states"
          note="The real composer unchanged: Enter submits, Shift+Enter breaks a line, commands, files and tool selection remain live."
        >
          <Board>
            <div className="grid gap-6 p-5 sm:p-7 xl:grid-cols-2">
              <Composer>
                <PromptComposer
                  modePicker={chatModePicker}
                  onSubmit={noop}
                  autoFocus={false}
                  placeholder="Ask anything, / for commands, @ for files"
                />
              </Composer>
              <div data-testid="composer-long">
                <Composer>
                  <PromptComposer
                    defaultValue="I want to compare accuracy, time allocation, and question selection across my recent full mocks, then turn those observations into a focused revision plan for the week without changing saved results or target scores."

                    modePicker={chatModePicker}
                    onSubmit={noop}
                    autoFocus={false}
                  />
                </Composer>
              </div>
              <div data-testid="composer-todo">
                <TodoComposer />
              </div>
              <div data-testid="composer-mock">
                <MockComposer />
              </div>
              <div data-testid="composer-file">
                <Composer>
                  <PromptComposer
                    defaultValue="Review this mock analysis."
                    attachments={
                      <AttachmentChip
                        name="mock-analysis.png"
                        type="image/png"
                        previewUrl="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9cAAAAASUVORK5CYII="
                        size={240_000}
                        status="ready"
                        onRemove={noop}
                      />
                    }

                    modePicker={chatModePicker}
                    onSubmit={noop}
                    autoFocus={false}
                  />
                </Composer>
              </div>
              <div data-testid="composer-disabled">
                <Composer>
                  <PromptComposer
                    disabled
                    disabledReason="Finish the active response before starting another."

                    modePicker={chatModePicker}
                    onSubmit={noop}
                    autoFocus={false}
                  />
                </Composer>
              </div>
              <div data-testid="composer-stop">
                <Composer>
                  <PromptComposer
                    defaultValue="Drafting a response"
                    status="streaming"
                    onStop={noop}

                    modePicker={chatModePicker}
                    onSubmit={noop}
                    autoFocus={false}
                  />
                </Composer>
              </div>
            </div>
          </Board>
        </Section>
        <Section
          full
          title="Ask / active generation"
          note="Review-only connecting, thinking and writing state. Exact 4-second green beam; reduced motion shows the static border instead."
        >
          <div className="grid gap-6 xl:grid-cols-3">
            {(["connecting", "thinking", "writing"] as const).map((phase) => (
              <div
                key={phase}
                data-testid={`beam-${phase}`}
                className="space-y-4 rounded-lg border border-border/70 bg-card p-4"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {phase}
                </p>
                <SyntheticWorkspace phase={phase}>
                  {() => (
                    <PromptComposer
                      defaultValue="How should I review this mock?"
                      status="streaming"
                      borderBeam

                      modePicker={chatModePicker}
                      onSubmit={noop}
                      onStop={noop}
                      autoFocus={false}
                    />
                  )}
                </SyntheticWorkspace>
                <p className="min-h-12 text-sm text-muted-foreground">
                  {phase === "writing"
                    ? "I’m organizing your review into three useful checks."
                    : phase === "thinking"
                      ? "Thinking through your question…"
                      : "Connecting securely…"}
                </p>
              </div>
            ))}
          </div>
        </Section>
      </ModeSet>
    </PaletteSet>
  );
}
