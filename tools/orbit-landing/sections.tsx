import { useState } from "react";
import { FaqAccordion } from "@/components/faq-accordion";
import { PlainIcon } from "@/components/icon";
import { FAQ_GROUPS } from "@/components/landing/faq-data";
import { Sample } from "./sample";
import { Lines } from "./art";
import { type Device } from "./timing";

const cards = [
  {
    title: "Plan your day",
    detail: "Put today’s tasks, habits and study sessions on one calendar.",
    device: "phone",
  },
  {
    title: "Track progress",
    detail: "See how your practice scores change from one attempt to the next.",
    device: "computer",
  },
  {
    title: "Reflect in private",
    detail: "Write down what worked and what you want to try tomorrow.",
    device: "tablet",
  },
] as const;
const tools = [
  [
    "sparkles",
    "AI study coach",
    "Ask about your results or draft a list of tasks. You review every change.",
  ],
  [
    "chart",
    "Mock tracker",
    "Compare attempts by subject, paper or platform and spot where you lost marks.",
  ],
  [
    "cloud",
    "Cloud files",
    "Organize notes and study material in folders you can open on your other devices.",
  ],
  [
    "rotateCcw",
    "Manual backups",
    "Download a copy of your data. Choose separately whether to include your journal.",
  ],
] as const;
const [start, , privacy, backups] = FAQ_GROUPS;
const groups = [
  {
    title: "Getting started",
    items: [
      {
        question: "Can I use Orbit Zone without taking exams?",
        answer:
          "Yes. Use personal tasks, your calendar and journal on their own. Mock tracking and study plans are there when you need them.",
      },
      start.items[2],
      start.items[0],
    ],
  },
  {
    title: "Privacy and data",
    items: [
      privacy.items[1],
      privacy.items[0],
      {
        question: "How do I back up my data?",
        answer:
          "Download a manual backup from Settings. You choose whether to include journal entries. Keep the downloaded file private, since exported entries are readable. You can preview a backup before restoring it.",
      },
      backups.items[1],
    ],
  },
];

export function Features({ select }: { select: (device: Device) => void }) {
  return (
    <section className="wrap features" id="features">
      <h2 className="display" data-scene="0">
        A rhythm
        <br />
        of your own.
      </h2>
      <div className="cards">
        {cards.map(({ title, detail, device }, index) => (
          <a
            key={title}
            href="#player"
            onClick={() => select(device)}
            data-scene={index * 0.038}
            aria-label={"Watch " + title.toLowerCase() + " on " + device}
          >
            <Lines index={index} />
            <span className="corner" aria-hidden="true">
              ↗
            </span>
            <div>
              <h3>{title}</h3>
              <p>{detail}</p>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
export function Workspace() {
  const [open, setOpen] = useState(false);
  return (
    <section className="wrap live" id="workspace">
      <div className="split-title" data-scene="0">
        <h2 className="display">Try a study day.</h2>
        <p>
          Explore an SSC aspirant’s sample workspace. Check a score or finish a task. Nothing is
          saved.
        </p>
      </div>
      <div className="sample" data-expanded={open}>
        <Sample />
      </div>
      <button
        type="button"
        className="toggle-demo"
        aria-expanded={open}
        onClick={() => {
          if (open) document.getElementById("workspace")?.scrollIntoView();
          setOpen(!open);
        }}
      >
        {open ? "Compact view" : "Expand demo"}{" "}
        <PlainIcon name={open ? "minimize" : "maximize"} size={17} />
      </button>
    </section>
  );
}
export function Tools() {
  return (
    <section className="wrap extras">
      <h2 className="display" data-scene="0">
        More tools,
        <br />
        when you need them.
      </h2>
      <div className="tool-list">
        {tools.map(([icon, title, description]) => (
          <article key={title} data-scene="0">
            <PlainIcon name={icon} size={26} />
            <div>
              <h3>{title}</h3>
              <p>{description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
export function Questions() {
  return (
    <section className="wrap questions" id="faq">
      <h2 className="display" data-scene="0">
        Questions
        <br />
        answered.
      </h2>
      <div>
        {groups.map(({ title, items }) => (
          <div className="grouped" key={title}>
            <h3>{title}</h3>
            <FaqAccordion items={items} />
          </div>
        ))}
      </div>
    </section>
  );
}
