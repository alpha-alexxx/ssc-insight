"use client";

import * as React from "react";
import { Icon, type IconName } from "@/components/icon";
import { MAX_ATTACHED_IMAGES } from "@/components/shared/ai/image";
import { cn } from "@/lib/utils";

/**
 * The first screen of each /ask mode — the one place a mode explains itself
 * before anything has been run.
 *
 *   chat    a small greeting, four compact starting points that ask real
 *           questions about the tracker, and a scope strip
 *   todo    what the planning mode does, its three stages, and the facts that
 *           decide what a run will do
 *   mock    the same for reading a scorecard into the mock form
 *
 * The two tool screens carry no controls: the composer above the transcript
 * owns the field, the window pill and the clip, so a starting point here would
 * be a second way to begin the same run. They also never repeat the caption
 * that already sits above the field — they say what the reader cannot see
 * elsewhere (the stages, the window's role, whether screenshots are on).
 *
 * Presentational on purpose. Scrolling belongs to the host (`/ask` owns a
 * single scroller per state): a second scroll container here would nest inside
 * the transcript's, and the inner one would never receive the wheel.
 */

const STARTERS: {
  title: string;
  description: string;
  prompt: string;
}[] = [
  {
    title: "Find what is costing you marks",
    description: "Review recent mocks for recurring mistakes.",
    prompt: "Where am I losing the most marks across my recent mocks, and what is causing it?",
  },
  {
    title: "Plan your next seven days",
    description: "Turn weak areas into focused study sessions.",
    prompt: "Build me a 7-day study plan from my weakest subjects and recent mock results.",
  },
  {
    title: "Check your accuracy trend",
    description: "Compare how you worked through your last five full mocks.",
    prompt: "Compare my accuracy and attempt rate across my last five full mocks. Is it improving?",
  },
  {
    title: "See what closes your target gap",
    description: "Find the next score that would make the biggest difference.",
    prompt: "How far is my latest score from my target, and what would close the gap fastest?",
  },
];

const SCOPE = [
  { icon: "shield" as const, label: "Chat never writes" },
  { icon: "history" as const, label: "Latest 20 full mocks" },
  { icon: "file" as const, label: "Personal notes never sent" },
];

/** The three stages of a planning run, in the order they happen. */
const TODO_STEPS = [
  {
    title: "Describe the work",
    detail: "A sentence or a paragraph, in your own words.",
  },
  {
    title: "Check the draft",
    detail: "Every proposed row is editable: title, date, priority, status, subtasks.",
  },
  {
    title: "Apply the ticks",
    detail: "Only the rows you leave checked are written, and they land in My Tasks.",
  },
];

const TODO_FACTS = [
  {
    icon: "calendar" as const,
    label: "Dates come from the window pill in the composer",
  },
  { icon: "shield" as const, label: "Nothing is written until you apply" },
  {
    icon: "listChecks" as const,
    label: "Personal todos only — the plan is untouched",
  },
];

/** The same three stages for reading a scorecard. */
const MOCK_STEPS = [
  {
    title: "Paste or attach",
    detail: `Scorecard text, or up to ${MAX_ATTACHED_IMAGES} screenshots through the clip.`,
  },
  {
    title: "Check the reading",
    detail: "Every subject row, question count and mark is shown before you accept it.",
  },
  {
    title: "Finish in the form",
    detail: "Reviewed values arrive prefilled in Add Mock; save it there.",
  },
];

/** Screenshots are the one fact that changes with the provider's vision gate. */
function mockFacts(visionEnabled?: boolean) {
  return [
    {
      icon: "image" as const,
      label: visionEnabled
        ? `Screenshots on — up to ${MAX_ATTACHED_IMAGES}`
        : "Screenshots off — paste the text instead",
    },
    { icon: "shield" as const, label: "Never saves; the mock form does" },
    {
      icon: "quant" as const,
      label: "Reads SSC scorecards and coaching-app results",
    },
  ];
}

function greeting(firstName?: string) {
  const hour = new Date().getHours();
  if (hour < 12) {
    return firstName ? `Morning, ${firstName}` : "Morning";
  }
  if (hour < 17) {
    return firstName ? `Afternoon, ${firstName}` : "Afternoon";
  }
  return firstName ? `Evening, ${firstName}` : "Evening";
}

/** The shape every mode's first screen shares: context, question, one sentence. */
function FirstScreen({
  icon,
  context,
  headline,
  intro,
  children,
}: {
  icon: IconName;
  context?: string;
  headline: React.ReactNode;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex w-full min-w-0 flex-col py-5 sm:py-8">
      <div className="flex flex-col items-start">
        {context ? (
          <div className="mb-3 flex items-center gap-2 text-[13px] font-medium text-primary">
            <Icon name={icon} size={15} className="size-[15px] shrink-0" />
            <span>{context}</span>
          </div>
        ) : null}

        <h2 className="max-w-[19ch] text-balance font-serif text-[24px] font-semibold leading-[1.2] tracking-[-0.025em] text-foreground sm:text-[28px]">
          {headline}
        </h2>

        <p className="mt-3 max-w-[58ch] text-[14px] leading-6 text-muted-foreground">{intro}</p>
      </div>

      {children}
    </div>
  );
}

/**
 * An ordered list, because the stages really are a sequence: a draft, then a
 * review, then one write. The numeral is the only marker Tailwind's reset
 * leaves, so it doubles as the list's visible numbering.
 */
function Stages({ steps }: { steps: readonly { title: string; detail: string }[] }) {
  return (
    <section className="mt-8" aria-labelledby="how-it-works">
      <h3 id="how-it-works" className="mb-2 text-[13px] font-medium text-foreground">
        How this works
      </h3>

      <ol aria-label="How this works" className="border-t border-border">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-b border-border py-3.5"
          >
            <span
              aria-hidden="true"
              className="pt-px text-[12px] font-medium tabular-nums text-primary"
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0">
              <span className="block text-[14px] font-medium leading-5 text-foreground">
                {step.title}
              </span>
              <span className="mt-1 block text-[13px] leading-5 text-muted-foreground">
                {step.detail}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The quiet facts strip, the same chip grammar the chat screen closes with. */
function Facts({
  label,
  facts,
}: {
  label: string;
  facts: readonly { icon: IconName; label: string }[];
}) {
  return (
    <section className="mt-7 border-t border-border pt-4" aria-labelledby="ask-scope">
      <h3 id="ask-scope" className="text-[12px] font-medium text-foreground">
        {label}
      </h3>
      <ul
        aria-label={label}
        className="mt-2 flex flex-col gap-1.5 text-[12px] leading-5 text-muted-foreground"
      >
        {facts.map((fact) => (
          <li key={fact.label} className="flex items-start gap-2">
            <Icon name={fact.icon} size={13} tone="primary" className="mt-1 shrink-0" />
            <span>{fact.label}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function AskEmptyState({
  firstName,
  disabled,
  onPick,
}: {
  firstName?: string;
  /** AI is not configured (or a turn is in flight): cards are shown but inert. */
  disabled?: boolean;
  onPick: (prompt: string) => void;
}) {
  return (
    <FirstScreen
      icon="chat"
      headline={`${greeting(firstName)}. What would help most today?`}
      intro="Ask about your results, study habits or next steps. Your tracker snapshot gives the coach context for each answer."
    >
      {/* ── Starter prompts ──────────────────────────────── */}
      <section className="mt-8" aria-labelledby="starting-points">
        <h3 id="starting-points" className="mb-2 text-[13px] font-medium text-foreground">
          Start with a question
        </h3>

        <ul
          aria-label="Suggested questions"
          className="grid grid-cols-1 border-y border-border sm:grid-cols-2"
        >
          {STARTERS.map((item) => (
            <li key={item.title} className="flex min-w-0 border-b border-border sm:odd:border-r">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(item.prompt)}
                className={cn(
                  "group/starter relative flex h-full w-full min-w-0 cursor-pointer flex-col px-3 py-4 text-left outline-none transition-colors duration-150 sm:px-4 sm:py-5",
                  "hover:bg-accent/55 focus-visible:bg-accent/55 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/45",
                  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent",
                  "motion-reduce:transition-none",
                )}
              >
                <span className="block text-[14px] font-medium leading-5 text-foreground">
                  {item.title}
                </span>
                <span className="mt-1.5 block text-[13px] leading-5 text-muted-foreground">
                  {item.description}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Privacy & scope strip ────────────────────────── */}
      <Facts label="How Ask uses your data" facts={SCOPE} />
    </FirstScreen>
  );
}

/**
 * Todo mode before its first run: what the mode does, in what order, and the
 * two facts a person needs going in (where the dates come from, and that
 * nothing is written until they apply). The window pill, the field and the
 * Send button all live in the composer below, so this screen holds no control.
 */
export function TodoWorkspace() {
  return (
    <FirstScreen
      icon="listChecks"
      context="Todo planning"
      headline="What should the next few days hold?"
      intro="Describe it above. The model drafts the todos and you decide what lands — created, moved, ticked, or sent to Trash."
    >
      <Stages steps={TODO_STEPS} />
      <Facts label="What this mode does" facts={TODO_FACTS} />
    </FirstScreen>
  );
}

/**
 * Mock mode before its first run. Screenshots are the composer's clip and only
 * work when the provider's vision gate is on, so the strip says which of the
 * two it is instead of promising an input this build cannot take.
 */
export function MockWorkspace({ visionEnabled }: { visionEnabled?: boolean }) {
  return (
    <FirstScreen
      icon="quant"
      context="Mock entry"
      headline={
        visionEnabled
          ? "Paste a scorecard, or attach its screenshot."
          : "Paste a scorecard, and I'll read the marks back."
      }
      intro="The marks come back as an editable draft, then carry across to the mock form prefilled. That form still does the saving."
    >
      <Stages steps={MOCK_STEPS} />
      <Facts label="What this mode does" facts={mockFacts(visionEnabled)} />
    </FirstScreen>
  );
}
