import { PlainIcon } from "@/components/ui/icon";
import { Lines } from "./art";
import { type Device } from "@/components/landing/orbit/timing";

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
