"use client";

import {
  StreamingText,
  AnswerActions,
  type AnswerSource,
} from "@/features/ai/client/streaming-answer";
import type { AiScreenContext, ChatAnswerVersion } from "@/features/ai/client-types";
import { parseTaskSuggestions, type TaskSuggestion } from "@/features/ai/task-suggestion";
import { ResponseVersions } from "@/features/ai/client/response-versions";
import { SelectionActions, type SelectionRequest } from "@/components/ui/selection-actions";
import { Button } from "@/components/ui/button";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { ThinkingIndicator } from "@/features/ai/client/thinking-indicator";
import { MessageEdit } from "@/components/ui/message-edit";
import { api } from "@/platform/http/browser-api-client";
import { cn } from "@/components/ui/class-names";
import { shortDate } from "@/platform/format";
import { AskMarkdown, markdownColumnClass } from "./ask-markdown";
import { AskActionBlock } from "./ask-action-block";
import { ToolInvocationCard, type ReviewableTodoSuggestion } from "./tool-invocation-card";
import type { ChatToolCall } from "@/features/ai/client-types";

interface AIChat {
  streaming: boolean;
  messages: Array<{ id: string }>;
  editResend: (id: string, text: string) => void;
  regenerateLast: () => void;
  retryLast: () => void;
  /** Replace one finished answer's text (the selection toolbar's Keep). */
  updateAnswer: (id: string, text: string) => void;
  versionIndexes: Record<string, number>;
  selectVersion: (messageId: string, index: number) => void;
  send: (
    text: string,
    screen?: AiScreenContext | null,
    retry?: boolean,
    images?: string[],
  ) => Promise<void>;
}

export interface AskMessageProps {
  message: {
    id: string;
    role: "user" | "assistant";
    content: string | Array<string | { type: "citation"; label: string; href?: string }>;
    at?: string;
    model?: string;
    reasoning?: string;
    reasoningSeconds?: number;
    reasoningStartedAt?: number;
    stopped?: boolean;
    truncated?: boolean;
    versions?: ChatAnswerVersion[];
    error?: string;
    sources?: AnswerSource[];
    followUps?: string[];
    toolCalls?: ChatToolCall[];
  };
  ai: { chat: AIChat };
  onRetry: () => void;
  onReviewTask: (suggestion: TaskSuggestion) => void;
  onReviewToolTodos?: (suggestions: ReviewableTodoSuggestion[]) => void;
  screenContext: AiScreenContext;
  phase?: "connecting" | "thinking" | "writing" | "idle" | null;
  waitingSince?: number;
}

const clock = (iso?: string) => {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
};

/** Streams one passage's rewrite; a failed request makes the pill offer Try again. */
async function* rewritePassage(request: SelectionRequest): AsyncIterable<string> {
  const answer = await api<{ text: string }>("/api/ai/rewrite", {
    method: "POST",
    signal: request.signal,
    body: JSON.stringify({
      text: request.text,
      ...(request.instruction ? { instruction: request.instruction } : {}),
      ...(request.before ? { before: request.before.slice(-400) } : {}),
      ...(request.after ? { after: request.after.slice(0, 400) } : {}),
    }),
  });
  yield answer.text;
}

function UserTurn({
  text,
  onSubmit,
  disabled,
}: {
  text: string;
  onSubmit: (t: string) => void;
  disabled: boolean;
}) {
  return (
    <MessageEdit
      text={text}
      onSubmit={onSubmit}
      disabled={disabled}
      disabledReason="Wait for the answer to finish"
      className="ml-auto max-w-[94%] sm:max-w-[80%]"
    >
      {text}
    </MessageEdit>
  );
}

function AssistantTurn({
  message,
  ai,
  onRetry,
  onReviewTask,
  onReviewToolTodos,
  phase,
  waitingSince,
}: Pick<
  AskMessageProps,
  "message" | "ai" | "onRetry" | "onReviewTask" | "onReviewToolTodos" | "phase" | "waitingSince"
>) {
  const lastId = ai.chat.messages[ai.chat.messages.length - 1]?.id;
  const isLast = message.id === lastId;
  const live = isLast && ai.chat.streaming;
  const status = live
    ? "streaming"
    : message.stopped
      ? "stopped"
      : message.error
        ? "error"
        : "done";
  const plain =
    typeof message.content === "string"
      ? message.content
      : message.content
          .map((segment) => (typeof segment === "string" ? segment : segment.label))
          .join("");
  const steps = message.reasoning
    ? message.reasoning
        .split(/(?<=[.!?])\s+/)
        .filter(Boolean)
        .map((label) => ({ label }))
    : [];
  const hasAnswer = plain.trim().length > 0;
  const toolCalls = message.toolCalls ?? [];
  const time = clock(message.at);
  const parsed = parseTaskSuggestions(plain);
  /**
   * The selection toolbar renders the text itself, so it is only offered where
   * the answer is one prose block. A Markdown answer (headings, tables, fenced
   * code) keeps the real renderer — the pill reads its own text node and could
   * not measure a highlight inside arbitrary markup.
   */
  const proseOnly = !/(^|\n)\s*(#{1,6}\s|```|\|)/.test(parsed.text);
  const versionCount = (message.versions?.length ?? 0) + 1;
  const versionIndex = ai.chat.versionIndexes[message.id] ?? versionCount - 1;

  const answerBody = (
    <>
      {/* A settled prose answer is editable in place: select a sentence, pick an
          action, and the rewrite streams into the selection. */}
      {proseOnly && !live ? (
        <SelectionActions
          value={parsed.text}
          onValueChange={(next) => ai.chat.updateAnswer(message.id, next)}
          actions={[
            { id: "improve", label: "Improve", pendingLabel: "Improving" },
            { id: "shorten", label: "Shorten", pendingLabel: "Shortening" },
          ]}
          more={[
            { id: "clarify", label: "Clarify", pendingLabel: "Clarifying" },
            { id: "plain", label: "Plain English", pendingLabel: "Rewriting" },
          ]}
          onAction={rewritePassage}
          placeholder="Describe an edit"
          className={cn("text-ask leading-[1.72] text-foreground", markdownColumnClass)}
        />
      ) : (
        <StreamingText
          status={status}
          density="compact"
          onRetry={onRetry}
          data-streaming={live}
          className={cn("text-foreground", markdownColumnClass)}
        >
          <AskMarkdown content={parsed.text} />
        </StreamingText>
      )}
      {parsed.suggestions.map((suggestion, index) => (
        <section
          key={`${suggestion.title}-${index}`}
          aria-label={`Suggested task: ${suggestion.title}`}
          className="mt-3.5"
        >
          <h3 className="text-ask-title-sm font-semibold leading-5 text-foreground">
            {suggestion.title}
          </h3>
          <p className="mt-0.5 text-ask leading-[1.5] text-muted-foreground">
            {[
              suggestion.dueDate ? `Due ${shortDate(suggestion.dueDate)}` : null,
              suggestion.priority !== "normal" ? `${suggestion.priority} priority` : null,
              suggestion.status
                ? suggestion.status === "in_progress"
                  ? "starts in progress"
                  : "starts as To do"
                : null,
              suggestion.groupName ? `Group: ${suggestion.groupName}` : null,
            ]
              .filter(Boolean)
              .join(" · ") || "Review the date and details before adding it."}
          </p>
          {suggestion.urlRemovedReason ? (
            <p className="mt-1.5 text-ask leading-4 text-warning">{suggestion.urlRemovedReason}</p>
          ) : null}
          <AskActionBlock
            className="mt-2.5"
            kind="proposal"
            title="Turn this into a task"
            description="Open it in the editable Todo review. Nothing is added until you apply."
            action={
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={live}
                onClick={() => onReviewTask(suggestion)}
              >
                Review task
              </Button>
            }
          />
        </section>
      ))}
    </>
  );

  if (!hasAnswer && !live && !message.reasoning && toolCalls.length === 0) return null;

  return (
    <article aria-label="Coach reply" className="group/turn flex w-full flex-col pt-0.5">
      <header className="mb-1.5 flex min-h-4 items-center">
        <span className="flex items-center gap-1.5 text-ask font-medium leading-none text-muted-foreground">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-primary/70" />
          Study coach
        </span>
        {time ? (
          <span className="ml-attached text-ask tabular-nums leading-none text-muted-foreground/75">
            {time}
          </span>
        ) : null}
      </header>

      {message.reasoning ? (
        <ThinkingTrace
          variant="reasoning"
          status={live && !hasAnswer ? "running" : "done"}
          startedAt={message.reasoningStartedAt}
          duration={message.reasoningSeconds ? message.reasoningSeconds * 1000 : undefined}
          steps={steps}
          className="mb-1.5 text-ask [&_button]:text-ask [&_li]:text-ask [&_span]:text-ask [&_svg]:size-3.5"
        />
      ) : null}

      {toolCalls.length ? (
        <div className="mb-2 flex flex-col gap-1.5">
          {toolCalls.map((call) => (
            <ToolInvocationCard
              key={call.id}
              call={call}
              live={live}
              onReviewTodos={onReviewToolTodos}
            />
          ))}
        </div>
      ) : null}

      {live && !hasAnswer && !message.reasoning && toolCalls.length === 0 ? (
        <ThinkingIndicator
          variant="orbit"
          label={phase === "thinking" ? "Thinking it through" : "Reading your workspace"}
          startedAt={waitingSince}
        />
      ) : hasAnswer ? (
        versionCount > 1 ? (
          <ResponseVersions
            count={versionCount}
            index={versionIndex}
            onIndexChange={(index) => ai.chat.selectVersion(message.id, index)}
          >
            {answerBody}
          </ResponseVersions>
        ) : (
          answerBody
        )
      ) : null}

      {message.truncated && !live ? (
        <p className="mt-2.5 border-t border-border pt-2.5 text-ask leading-5 text-muted-foreground">
          The answer was cut at the length limit.{" "}
          <button
            type="button"
            onClick={() => ai.chat.regenerateLast()}
            className="cursor-pointer font-medium text-foreground underline decoration-border underline-offset-2 hover:decoration-foreground"
          >
            Try again
          </button>
        </p>
      ) : null}
      {hasAnswer && !live && message.sources?.length ? (
        <details className="mt-2 border-t border-border pt-2 text-xs leading-relaxed text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            Sources ({message.sources.length})
          </summary>
          <ul className="mt-1.5 flex list-disc flex-col gap-1 pl-4">
            {message.sources.map((source) => (
              <li key={source.name}>
                {source.href ? (
                  <a
                    href={source.href}
                    className="underline decoration-border underline-offset-2 hover:text-foreground"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {source.name}
                  </a>
                ) : (
                  source.name
                )}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {hasAnswer && !live ? (
        <div
          className={cn(
            "mt-related flex transition-opacity duration-150",
            "opacity-70 focus-within:opacity-100 hover:opacity-100 group-hover/turn:opacity-100",
            "[@media(hover:none)]:opacity-100 motion-reduce:transition-none",
          )}
        >
          <AnswerActions
            copyText={plain}
            onRegenerate={isLast ? () => ai.chat.regenerateLast() : undefined}
            sources={message.sources}
            disabled={ai.chat.streaming}
            className="-ml-1.5"
          />
        </div>
      ) : null}
    </article>
  );
}

export function AskMessage({
  message,
  ai,
  onRetry,
  onReviewTask,
  onReviewToolTodos,
  phase,
  waitingSince,
}: AskMessageProps) {
  if (message.role === "user") {
    const text = typeof message.content === "string" ? message.content : "";
    return (
      <UserTurn
        text={text}
        disabled={ai.chat.streaming}
        onSubmit={(next) => ai.chat.editResend(message.id, next)}
      />
    );
  }
  return (
    <AssistantTurn
      message={message}
      ai={ai}
      onRetry={onRetry}
      onReviewTask={onReviewTask}
      onReviewToolTodos={onReviewToolTodos}
      phase={phase}
      waitingSince={waitingSince}
    />
  );
}
