import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Button } from "@/components/button";
import { PlainIcon as Icon } from "@/components/icon";
import { WorkspaceSidebarBody } from "@/components/workspace-sidebar";
import { CONCEPTS, TODAY, type Concept } from "./sample";
import { Workspace, start, useJournal, useWorkspace, type Scenario } from "./workspace";
import { outsideJournal } from "./offline";
import { Overview, SaveButton, WritingDesk } from "./desks";
import { Tool } from "./widgets";
import { Insights, Letters, Timeline } from "./views";
import { Panels } from "./panels";

function Sidebar({ expanded = true, phone = false }: { expanded?: boolean; phone?: boolean }) {
  return (
    <WorkspaceSidebarBody
      view="journal"
      userName="Ankit Sharma"
      userEmail="Sample workspace"
      userImage=""
      expanded={expanded}
      variant={phone ? "mobile" : "desktop"}
      onGoTo={outsideJournal}
      onAddMock={outsideJournal}
    />
  );
}

function Options() {
  const { concept, switchTo } = useJournal();
  return (
    <div className="options" role="group" aria-label="Journal concepts">
      {(Object.keys(CONCEPTS) as Concept[]).map((key) => (
        <button
          key={key}
          aria-label={`${key} · ${CONCEPTS[key]}`}
          title={CONCEPTS[key]}
          aria-pressed={key === concept}
          onClick={() => switchTo(key)}
        >
          <b>{key}</b>
          <span>{CONCEPTS[key]}</span>
        </button>
      ))}
    </div>
  );
}

function Navigation() {
  const { concept, screen, book, show, go, select, status } = useJournal();
  return (
    <nav className="journal-nav" aria-label="Journal sections">
      {start(concept) === "overview" && (
        <button
          aria-label="Overview"
          aria-current={screen === "overview" ? "page" : undefined}
          onClick={() => go("overview")}
        >
          <Icon name="dashboard" />
          <span>Overview</span>
        </button>
      )}
      {(
        [
          ["write", "Today", "notebookPen"],
          ["timeline", "Timeline", "history"],
          ["insights", "Insights", "chart"],
          ["letters", "Letters", "mail"],
        ] as const
      ).map(([view, label, icon]) => (
        <button
          key={view}
          aria-current={screen === view ? "page" : undefined}
          onClick={() => (view === "write" ? select(TODAY) : go(view))}
        >
          <Icon name={icon} />
          {label}
        </button>
      ))}
      <button
        className="book-select"
        aria-label={`Collections · ${book.name}`}
        onClick={() => show("books")}
      >
        <Icon name="book" />
        <span>{book.name}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {screen !== "write" && ["saving", "unsaved"].includes(status) && <SaveButton />}
    </nav>
  );
}

function Review({
  reset,
  scenario,
  dark,
  toggle,
}: {
  reset: (next: Scenario) => void;
  scenario: Scenario;
  dark: boolean;
  toggle: () => void;
}) {
  const { panel, show, go, concept } = useJournal();
  const [choice, choose] = useState<Scenario>(scenario);
  const [palette, setPalette] = useState(document.documentElement.dataset.theme);
  if (panel === "reset")
    return (
      <div className="stack">
        <p>
          Loading {choice.toLowerCase()} will replace all entries, drafts and letters in this
          preview.
        </p>
        <Button onClick={() => reset(choice)}>Reset and load</Button>
        <Button variant="secondary" onClick={() => show(null)}>
          Keep my changes
        </Button>
      </div>
    );
  return (
    <div className="stack">
      <p>
        All five designs share one in-memory journal. Sample time is 15 December 2026 in India.
        Changes last until reload or reset.
      </p>
      <Options />
      <Button variant="secondary" onClick={() => go(start(concept))}>
        Open {CONCEPTS[concept]}
      </Button>
      <Button variant="secondary" onClick={toggle}>
        {dark ? "Use light mode" : "Use dark mode"}
      </Button>
      <label>
        Theme palette
        <select
          value={palette}
          onChange={(event) => {
            document.documentElement.dataset.theme = event.target.value;
            setPalette(event.target.value);
          }}
        >
          {["lime", "graphite", "terracotta", "rose", "blue", "violet"].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <label>
        Sample scenario
        <select value={choice} onChange={(event) => choose(event.target.value as Scenario)}>
          {["Sample", "Empty", "Loading", "Saving", "Error", "Conflict"].map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <Button onClick={() => show("reset")}>Load scenario</Button>
    </div>
  );
}

function Frame({
  scenario,
  reset,
  dark,
  toggle,
}: {
  scenario: Scenario;
  reset: (next: Scenario) => void;
  dark: boolean;
  toggle: () => void;
}) {
  const {
    concept,
    focused,
    focus,
    go,
    panel,
    screen,
    loading,
    show,
    save,
    status,
    notice,
    date,
    select,
  } = useJournal();
  const [expanded, expand] = useState(true);
  useEffect(() => {
    const home = () => go(start(concept));
    const outside = () => show("outside");
    const shortcut = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !panel) focus(false);
      if ((event.metaKey || event.ctrlKey) && event.key === "s") {
        event.preventDefault();
        void save();
      }
    };
    window.addEventListener("journal-home", home);
    window.addEventListener("outside-journal", outside);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener("journal-home", home);
      window.removeEventListener("outside-journal", outside);
      window.removeEventListener("keydown", shortcut);
    };
  }, [go, concept, focus, panel, show, save]);
  return (
    <div className={`frame concept-${concept} ${focused ? "focused" : ""}`}>
      {!focused && (
        <aside className={expanded ? "expanded" : ""}>
          <Sidebar expanded={expanded} />
        </aside>
      )}
      <div className={`shell screen-${screen}`}>
        {!focused && (
          <>
            <header className="review-bar">
              <div className="rail-toggle">
                <Tool label="Toggle sidebar" icon="panelLeft" onClick={() => expand(!expanded)} />
              </div>
              <div className="mobile-only">
                <Tool label="Workspace menu" icon="menu" onClick={() => show("sidebar")} />
              </div>
              <strong>Journal</strong>
              <small className="sample">Offline preview</small>
              <Options />
              <Tool
                label={dark ? "Light mode" : "Dark mode"}
                icon={dark ? "sun" : "moon"}
                onClick={toggle}
              />
              <Tool
                label="Compare designs and scenarios"
                icon="sliders"
                onClick={() => show("review")}
              />
            </header>
            <Navigation />
          </>
        )}
        {status === "conflict" || status === "error" ? (
          <div className="issue" role="alert">
            {status === "error"
              ? "Save failed. Your draft is safe here."
              : "Another device saved changes."}
            <SaveButton />
          </div>
        ) : null}
        <main className="journal-scroll">
          <div className="canvas">
            {screen !== "write" && date !== TODAY && (
              <Button variant="link" className="mb-2" onClick={() => select(date)}>
                Return to selected page
              </Button>
            )}
            {loading ? (
              <div className="stack" role="status">
                Loading sample pages…
                <div className="h-28 rounded-xl bg-muted" />
                <div className="h-64 rounded-xl bg-muted" />
              </div>
            ) : (
              {
                overview: <Overview />,
                write: <WritingDesk />,
                timeline: <Timeline />,
                insights: <Insights />,
                letters: <Letters />,
              }[screen]
            )}
          </div>
        </main>
      </div>
      {notice && !panel && (
        <div role="status" className="notice">
          {notice}
        </div>
      )}
      <Panels
        review={<Review scenario={scenario} reset={reset} dark={dark} toggle={toggle} />}
        sidebar={
          <div className="h-[65dvh]">
            <Sidebar phone />
          </div>
        }
      />
    </div>
  );
}

function Journal({
  concept,
  setConcept,
  ...props
}: Parameters<typeof Frame>[0] & { concept: Concept; setConcept: (next: Concept) => void }) {
  const state = useWorkspace(concept, setConcept, props.scenario);
  return (
    <Workspace.Provider value={state}>
      <Frame {...props} />
    </Workspace.Provider>
  );
}

function App() {
  const [concept, setConcept] = useState<Concept>("A");
  const [dark, setDark] = useState(false);
  const [fixture, load] = useState({ scenario: "Sample" as Scenario, id: 0 });
  return (
    <Journal
      key={fixture.id}
      concept={concept}
      setConcept={setConcept}
      dark={dark}
      toggle={() => {
        document.documentElement.classList.toggle("dark", !dark);
        setDark(!dark);
      }}
      scenario={fixture.scenario}
      reset={(scenario) => load({ scenario, id: fixture.id + 1 })}
    />
  );
}

createRoot(document.getElementById("root")!).render(<App />);
