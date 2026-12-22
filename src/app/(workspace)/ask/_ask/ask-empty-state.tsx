"use client";

import * as React from "react";
import { Icon, type IconName } from "@/components/ui/icon";
import { MAX_ATTACHED_IMAGES } from "@/features/ai/client/image";
import { cn } from "@/components/ui/class-names";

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

function Lead({
  icon,
  context,
  headline,
  intro,
  align = "start",
}: {
  icon: IconName;
  context?: string;
  headline: React.ReactNode;
  intro: React.ReactNode;
  align?: "start" | "center";
}) {
  const centered = align === "center";
  return (
    <div className={cn("flex flex-col", centered ? "items-center" : "items-start")}>
      {context ? (
        <div className="mb-2 flex items-center justify-center gap-2 text-[12px] font-medium text-primary">
          <Icon name={icon} size={14} className="size-3.5 shrink-0" />
          <span>{context}</span>
        </div>
      ) : null}
      <h2
        className={cn(
          "max-w-[26ch] text-balance font-serif text-[24px] font-semibold leading-[1.18] tracking-[-0.025em] text-foreground sm:text-[27px]",
          centered && "mx-auto",
        )}
      >
        {headline}
      </h2>
      <p
        className={cn(
          "mt-2.5 max-w-[60ch] text-[13px] leading-[1.55] text-muted-foreground",
          centered && "mx-auto",
        )}
      >
        {intro}
      </p>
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
    <section className="mt-6" aria-labelledby="how-it-works">
      <h3 id="how-it-works" className="mb-2 text-[13px] font-medium text-foreground">
        How this works
      </h3>

      <ol aria-label="How this works" className="border-t border-border">
        {steps.map((step, index) => (
          <li
            key={step.title}
            className="grid min-w-0 grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-b border-border py-3"
          >
            <span
              aria-hidden="true"
              className="pt-px text-[12px] font-medium tabular-nums text-primary"
            >
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-medium leading-5 text-foreground">
                {step.title}
              </span>
              <span className="mt-0.5 block text-[12px] leading-[1.55] text-muted-foreground">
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
    <section className="mt-5 border-t border-border pt-3.5" aria-labelledby="ask-scope">
      <h3 id="ask-scope" className="text-[12px] font-medium text-foreground">
        {label}
      </h3>
      <ul
        aria-label={label}
        className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5 text-xs leading-5 text-muted-foreground"
      >
        {facts.map((fact) => (
          <li key={fact.label} className="flex items-start gap-1.5">
            <Icon name={fact.icon} size={12} tone="primary" className="mt-[3px] shrink-0" />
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
  part = "all",
}: {
  firstName?: string;
  /** AI is not configured (or a turn is in flight): cards are shown but inert. */
  disabled?: boolean;
  onPick: (prompt: string) => void;
  part?: "all" | "lead" | "support";
}) {
  const lead = (
    <Lead
      align="center"
      icon="chat"
      headline={`${greeting(firstName)}. What would help most today?`}
      intro="Ask about your results, study habits or next steps. Your tracker snapshot gives the coach context for each answer."
    />
  );
  const support = (
    <>
      <section className="mt-5" aria-labelledby="starting-points">
        <h3 id="starting-points" className="mb-2 text-[13px] font-medium text-foreground">
          Start with a question
        </h3>

        <ul aria-label="Suggested questions" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {STARTERS.map((item) => (
            <li key={item.title} className="flex min-w-0">
              <button
                type="button"
                disabled={disabled}
                onClick={() => onPick(item.prompt)}
                className={cn(
                  "group/starter relative flex min-h-11 h-full w-full min-w-0 cursor-pointer items-center gap-3 rounded-xl border border-border/80 bg-card/55 px-3 py-2.5 text-left outline-none transition-colors duration-150",
                  "hover:border-border hover:bg-card focus-visible:bg-card focus-visible:ring-2 focus-visible:ring-ring/45",
                  "disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-card/55",
                  "motion-reduce:transition-none",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[12.5px] font-medium leading-4 text-foreground">
                    {item.title}
                  </span>
                  <span className="mt-0.5 block text-xs leading-4 text-muted-foreground">
                    {item.description}
                  </span>
                </span>
                <Icon
                  name="arrowRight"
                  size={14}
                  className="size-3.5 shrink-0 text-muted-foreground transition-transform group-hover/starter:translate-x-0.5 motion-reduce:transition-none"
                />
              </button>
            </li>
          ))}
        </ul>
      </section>
      <Facts label="How Ask uses your data" facts={SCOPE} />
    </>
  );
  if (part === "lead") return lead;
  if (part === "support") return support;
  return (
    <div className="mx-auto flex w-full min-w-0 flex-col">
      {lead}
      {support}
    </div>
  );
}

/**
 * Todo mode before its first run: what the mode does, in what order, and the
 * two facts a person needs going in (where the dates come from, and that
 * nothing is written until they apply). The window pill, the field and the
 * Send button all live in the composer below, so this screen holds no control.
 */
export function TodoWorkspace({ part = "all" }: { part?: "all" | "lead" | "support" }) {
  const lead = (
    <Lead
      align="center"
      icon="listChecks"
      context="Todo planning"
      headline="What should the next few days hold?"
      intro="Describe it below. The model drafts the todos and you decide what lands — created, moved, ticked, or sent to Trash."
    />
  );
  const support = (
    <>
      <Stages steps={TODO_STEPS} />
      <Facts label="What this mode does" facts={TODO_FACTS} />
    </>
  );
  if (part === "lead") return lead;
  if (part === "support") return support;
  return (
    <div className="mx-auto flex w-full min-w-0 flex-col">
      {lead}
      {support}
    </div>
  );
}

export function PlanScheduleWorkspace({ part = "all" }: { part?: "all" | "lead" | "support" }) {
  const lead = (
    <Lead
      align="center"
      icon="calendar"
      context="Plan schedule"
      headline="Turn a goal into a reviewable study schedule."
      intro="The coach can use your selected mock context, relevant saved schedules, and task dates to suggest a custom schedule. Nothing is saved until you review and apply it."
    />
  );
  const support = (
    <Facts
      label="Your control"
      facts={[
        { icon: "calendar", label: "You choose the date window" },
        { icon: "shield", label: "Every row stays editable before applying" },
        { icon: "history", label: "Choose how much mock data to share" },
      ]}
    />
  );
  if (part === "lead") return lead;
  if (part === "support") return support;
  return (
    <div className="mx-auto flex w-full min-w-0 flex-col">
      {lead}
      {support}
    </div>
  );
}

/**
 * Mock mode before its first run. Screenshots are the composer's clip and only
 * work when the provider's vision gate is on, so the strip says which of the
 * two it is instead of promising an input this build cannot take.
 */
export function MockWorkspace({
  visionEnabled,
  part = "all",
}: {
  visionEnabled?: boolean;
  part?: "all" | "lead" | "support";
}) {
  const lead = (
    <Lead
      align="center"
      icon="quant"
      context="Mock entry"
      headline={
        visionEnabled
          ? "Paste a scorecard, or attach its screenshot."
          : "Paste a scorecard, and I'll read the marks back."
      }
      intro="The marks come back as an editable draft, then carry across to the mock form prefilled. That form still does the saving."
    />
  );
  const support = (
    <>
      <Stages steps={MOCK_STEPS} />
      <Facts label="What this mode does" facts={mockFacts(visionEnabled)} />
    </>
  );
  if (part === "lead") return lead;
  if (part === "support") return support;
  return (
    <div className="mx-auto flex w-full min-w-0 flex-col">
      {lead}
      {support}
    </div>
  );
}
