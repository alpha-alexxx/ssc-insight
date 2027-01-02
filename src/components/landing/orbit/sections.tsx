import { useState, type ReactNode } from "react";
import { FaqAccordion } from "@/components/ui/faq-accordion";
import { PlainIcon } from "@/components/ui/icon";
import { FAQ_GROUPS } from "../faq-data";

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

export function Workspace({ children }: { children: ReactNode }) {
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
        {children}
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
export function Questions() {
  return (
    <section className="wrap questions" id="faq">
      <noscript>
        <style>{".orbit-zone .faq-interactive{display:none}"}</style>
      </noscript>
      <h2 className="display" data-scene="0">
        Questions
        <br />
        answered.
      </h2>
      <div>
        {groups.map(({ title, items }) => (
          <div className="grouped" key={title}>
            <h3>{title}</h3>
            <div className="faq-interactive">
              <FaqAccordion items={items} />
            </div>
            <noscript>
              <dl>
                {items.map(({ question, answer }) => (
                  <div key={question}>
                    <dt>{question}</dt>
                    <dd>{answer}</dd>
                  </div>
                ))}
              </dl>
            </noscript>
          </div>
        ))}
      </div>
    </section>
  );
}
