"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon as Icon } from "@/components/ui/icon";
import { journalContentSchema, type JournalQuestion } from "@/features/journal/core";
import { useJournal } from "./use-journal-workspace";

const ANSWER_LIMIT = journalContentSchema.shape.answer.maxLength;

function reflectionStatus(status: ReturnType<typeof useJournal>["writing"]["state"]["status"]) {
  if (status === "saving") return "Saving reflection…";
  if (status === "saved") return "Reflection saved";
  if (status === "error") return "Reflection could not be saved yet";
  if (status === "conflict") return "Reflection changed on another device";
  return "Changes save automatically";
}

export function PromptReflection() {
  const { prompts, pickPrompt, refresh, locked, writing } = useJournal();
  const attached = writing.value.prompt;
  const answer = writing.value.answer;
  const [expanded, setExpanded] = useState(Boolean(attached && !answer));
  const answerRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!expanded) return;
    const frame = requestAnimationFrame(() => {
      answerRef.current?.focus();
      const end = answerRef.current?.value.length ?? 0;
      answerRef.current?.setSelectionRange(end, end);
    });
    return () => cancelAnimationFrame(frame);
  }, [attached?.intentId, expanded]);

  const choose = (prompt: JournalQuestion) => {
    pickPrompt(prompt);
    setExpanded(true);
  };

  if (attached || answer.trim()) {
    const question = attached?.text ?? "This reflection was saved without a question.";
    return (
      <section
        id="journal-reflection"
        className="paper prompts reflection-card"
        aria-labelledby="reflection-heading"
      >
        <div className="section-head">
          <h2 id="reflection-heading">
            <Icon name="notebookPen" />
            {expanded ? "Your reflection" : attached ? "Question for this page" : "Reflection"}
          </h2>
          {!expanded && (
            <Button size="sm" variant="secondary" onClick={() => setExpanded(true)}>
              {answer ? "Edit response" : "Write a response"}
            </Button>
          )}
        </div>
        {expanded ? (
          <div className="reflection-compose">
            <p className="reflection-question">{question}</p>
            <label>
              <span className="sr-only">Reflection</span>
              <textarea
                ref={answerRef}
                value={answer}
                rows={5}
                maxLength={ANSWER_LIMIT ?? undefined}
                disabled={locked}
                placeholder="Take your time. A sentence is enough."
                onChange={(event) => writing.update({ answer: event.target.value })}
              />
            </label>
            <div className="reflection-actions">
              <small role="status">{reflectionStatus(writing.state.status)}</small>
              <span>
                {answer.length} / {ANSWER_LIMIT}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setExpanded(false)}>
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="reflection-summary">
            <p>{question}</p>
            {answer && <blockquote>{answer}</blockquote>}
          </div>
        )}
      </section>
    );
  }

  const prompt = prompts.data?.[0];
  return (
    <section
      id="journal-reflection"
      className="paper prompts reflection-card"
      aria-labelledby="suggested-prompt-heading"
    >
      <div className="section-head">
        <h2 id="suggested-prompt-heading">
          <Icon name="notebookPen" />A question for today
        </h2>
        <span className="reflection-optional">Optional</span>
      </div>
      {prompts.isError ? (
        <div className="reflection-empty">
          <p>Today’s question could not load. You can keep writing without it.</p>
          <Button size="sm" variant="secondary" onClick={() => void prompts.refetch()}>
            Try again
          </Button>
        </div>
      ) : prompts.isPending ? (
        <p className="reflection-loading" role="status">
          Finding a question…
        </p>
      ) : prompt ? (
        <>
          <p className="reflection-question">{prompt.text}</p>
          <div className="reflection-offer">
            <Button
              size="sm"
              disabled={locked}
              onClick={() => choose(prompt)}
              icon={<Icon name="edit" size={14} />}
            >
              Write about this
            </Button>
            <Button size="sm" variant="ghost" disabled={locked} onClick={refresh}>
              Try another
            </Button>
          </div>
        </>
      ) : null}
    </section>
  );
}
