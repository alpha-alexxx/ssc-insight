"use client";

import * as React from "react";
import { Icon, PlainIcon, type IconName } from "@/components/icon";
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
  icon: IconName;
  tag: string;
  title: string;
  prompt: string;
}[] = [
  {
    icon: "target",
    tag: "Diagnostics",
    title: "Where am I losing marks?",
    prompt:
      "Where am I losing the most marks across my recent mocks, and what is causing it?",
  },
  {
    icon: "calendar",
    tag: "Next steps",
    title: "Plan my next 7 days",
    prompt:
      "Build me a 7-day study plan from my weakest subjects and recent mock results.",
  },
  {
    icon: "trend",
    tag: "Momentum",
    title: "Is my accuracy improving?",
    prompt:
      "Compare my accuracy and attempt rate across my last five full mocks. Is it improving?",
  },
  {
    icon: "flag",
    tag: "Goal check",
    title: "Am I on track for my target?",
    prompt:
      "How far is my latest score from my target, and what would close the gap fastest?",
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
    detail:
      "Every proposed row is editable: title, date, priority, status, subtasks.",
  },
  {
    title: "Apply the ticks",
    detail:
      "Only the rows you leave checked are written, and they land in My Tasks.",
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
    detail:
      "Every subject row, question count and mark is shown before you accept it.",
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

/** The shape every mode's first screen shares: pill, serif line, one sentence. */
function FirstScreen({
  icon,
  pill,
  headline,
  intro,
  children,
}: {
  icon: IconName;
  pill: string;
  headline: React.ReactNode;
  intro: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="mx-auto flex min-h-full w-full max-w-176 min-w-0 flex-col justify-center py-4 sm:py-6">
      <div className="flex flex-col items-start">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-[10.5px] font-medium text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_20%,transparent)]">
          <Icon name={icon} size={12} className="size-3 shrink-0" />
          <span>{pill}</span>
        </div>

        <h2 className="mt-3 font-serif text-[1.0625rem] font-medium leading-snug tracking-[-0.01em] text-foreground sm:text-[1.125rem]">
          {headline}
        </h2>

        <p className="mt-1.5 max-w-[60ch] text-[12.5px] leading-relaxed text-muted-foreground">
          {intro}
        </p>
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
function Stages({
  steps,
}: {
  steps: readonly { title: string; detail: string }[];
}) {
  return (
    <div className="mt-5">
      <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
        How this works
      </p>

      <ol aria-label="How this works" className="flex flex-col gap-1.5">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="flex min-w-0 items-start gap-2.5 rounded-xl bg-background/80 px-3 py-2 shadow-[inset_0_0_0_1px_var(--border)]"
          >
            <span
              aria-hidden="true"
              className="mt-px grid size-5 shrink-0 place-items-center rounded-md bg-muted/80 text-[10.5px] font-semibold tabular-nums text-muted-foreground"
            >
              {index + 1}
            </span>
            <span className="min-w-0">
              <span className="block text-[12.5px] font-medium leading-snug text-foreground">
                {step.title}
              </span>
              <span className="mt-0.5 block text-[11.5px] leading-snug text-muted-foreground">
                {step.detail}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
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
    <ul
      aria-label={label}
      className="mt-4 flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground"
    >
      {facts.map((fact) => (
        <li
          key={fact.label}
          className="inline-flex items-center gap-1 rounded-full bg-muted/40 px-2 py-0.5 shadow-[inset_0_0_0_1px_var(--border)]"
        >
          <Icon name={fact.icon} size={11} tone="primary" />
          <span>{fact.label}</span>
        </li>
      ))}
    </ul>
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
      icon="sparkles"
      pill="Personal Study Coach"
      headline={`${greeting(firstName)}. What would help most today?`}
      intro="Grounded in your tracker snapshot — never guessed from nothing."
    >
      {/* ── Starter prompts ──────────────────────────────── */}
      <div className="mt-5">
        <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-muted-foreground/80">
          Suggested starting points
        </p>

        <ul
          aria-label="Suggested questions"
          className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 sm:gap-2"
        >
          {STARTERS.map((item) => (
            <li key={item.title} className="flex min-w-0">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(item.prompt)}
                className={cn(
                  "group/starter relative flex h-full w-full min-w-0 cursor-pointer flex-col justify-between gap-1.5 rounded-xl bg-background/80 px-3 py-2.5 text-left",
                  "shadow-[inset_0_0_0_1px_var(--border)] outline-none transition-all duration-200",
                  "hover:bg-accent/35 hover:shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_40%,var(--border))]",
                  "focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-[0.99]",
                  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-background/80 disabled:hover:shadow-[inset_0_0_0_1px_var(--border)]",
                  "motion-reduce:transition-none",
                )}
              >
                <div className="flex w-full items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className="grid size-6 shrink-0 place-items-center rounded-lg bg-muted/80 text-muted-foreground transition-colors duration-200 group-hover/starter:bg-primary/10 group-hover/starter:text-primary"
                    >
                      <PlainIcon name={item.icon} size={13} />
                    </span>
                    <span className="truncate text-[10px] font-medium tracking-wide text-muted-foreground">
                      {item.tag}
                    </span>
                  </div>

                  <Icon
                    name="arrowUpRight"
                    size={12}
                    className="size-3 shrink-0 text-muted-foreground/40 transition-all duration-200 group-hover/starter:translate-x-0.5 group-hover/starter:-translate-y-0.5 group-hover/starter:text-primary"
                  />
                </div>

                <div className="min-w-0">
                  <span className="block text-[12.5px] font-medium leading-snug text-foreground transition-colors group-hover/starter:text-primary">
                    {item.title}
                  </span>
                  <span className="mt-0.5 line-clamp-1 block text-[11.5px] leading-snug text-muted-foreground">
                    {item.prompt}
                  </span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* ── Privacy & scope strip ────────────────────────── */}
      <Facts label="Privacy and data scope" facts={SCOPE} />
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
      pill="Todo workspace"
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
      pill="Mock workspace"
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
