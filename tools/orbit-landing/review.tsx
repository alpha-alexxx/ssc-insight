import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { PlainIcon } from "@/components/icon";
import { Button } from "@/components/button";
import { useInteractionReducedMotion } from "@/components/ui-interaction-motion";
import { Planet, Sky } from "./art";
import { Gravity } from "./gravity";
import { moons } from "./orbit";
import { Bento } from "./bento";
import { Glass } from "./glass";
import type { Maps } from "./earth";
import { Showcase, type Media } from "./showcase";
import { Features, Workspace, Tools, Questions } from "./sections";
import { useStory } from "./story";
import { variants, type Device, type Variant } from "./timing";
import "./review.css";
import "./sections.css";
import "./gravity.css";
import "./glass.css";

const config: { variant: Variant | null; media: Media; maps: Maps } = JSON.parse(
  document.getElementById("config")!.textContent!,
);
const titles = {
  eclipse: ["Your goals.", "Your pace.", "Your orbit."],
  gravity: ["Your life,", "in focus."],
  trajectory: ["Make every", "day count."],
};
const ending = {
  eclipse: ["Start with", "one small step."],
  gravity: ["Make space", "for your day."],
  trajectory: ["Give tomorrow", "a head start."],
};
const links = [
  ["Showcase", "showcase"],
  ["Features", "features"],
  ["Demo", "workspace"],
  ["FAQ", "faq"],
];

function Brand() {
  return <a className="brand" href="#top" aria-label="Orbit Zone home" />;
}
function Navigation() {
  return links.map(([title, section]) => (
    <a key={section} href={"#" + section}>
      {title}
    </a>
  ));
}
function Accounts({ free = false }: { free?: boolean }) {
  return (
    <>
      <a href="/sign-in">Sign in</a>
      <a href="/sign-up" className="join">
        {free ? "Get started free" : "Get started"}
      </a>
    </>
  );
}
function Header({ dark, toggle, glass }: { dark: boolean; toggle: () => void; glass: boolean }) {
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const compact = matchMedia("(max-width: 940px)");
    const reset = () => {
      if (!compact.matches) setMenu(false);
    };
    compact.addEventListener("change", reset);
    function dismiss(event: Event) {
      if (!header.current?.contains(event.target as Node)) setMenu(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      compact.removeEventListener("change", reset);
    };
  }, [menu]);
  return (
    <header
      ref={header}
      className="notch"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setMenu(false);
          trigger.current?.focus();
        }
      }}
      onClick={(event) => {
        if ((event.target as Element).closest("a")) setMenu(false);
      }}
    >
      {glass && <Glass open={menu} />}
      <Brand />
      <nav className="desktop" aria-label="Main">
        <Navigation />
      </nav>
      <div className="account">
        <button
          className="round"
          aria-label={dark ? "Use light theme" : "Use dark theme"}
          onClick={toggle}
        >
          <PlainIcon name={dark ? "sun" : "moon"} size={19} />
        </button>
        <div className="desktop">
          <Accounts />
        </div>
        <button
          ref={trigger}
          aria-label={menu ? "Close menu" : "Open menu"}
          aria-expanded={menu}
          aria-controls="menu"
          className="round mobile"
          onClick={() => setMenu(!menu)}
        >
          <PlainIcon name={menu ? "close" : "menu"} size={21} />
        </button>
      </div>
      <nav
        id="menu"
        className="mobile"
        aria-label="Mobile"
        hidden={!glass && !menu}
        inert={!menu}
        aria-hidden={!menu}
      >
        <Navigation />
        <Accounts free={glass} />
      </nav>
    </header>
  );
}
function Actions() {
  return (
    <div className="actions">
      <a className="join" href="/sign-up">
        Get started free <PlainIcon name="arrowRight" size={19} />
      </a>
      <a href="#player">
        <span className="play-icon" aria-hidden="true" />
        Watch demo
      </a>
    </div>
  );
}
function Opening({ variant }: { variant: Variant }) {
  return (
    <section className="opening" id="top">
      <Sky />
      {variant !== "gravity" && <Planet hero />}
      <div className="wrap lead">
        <h1 className="display">
          {titles[variant].map((line, index) => (
            <span key={line}>
              <span style={{ "--line-index": index } as React.CSSProperties}>{line} </span>
            </span>
          ))}
        </h1>
        <p>
          {variant === "gravity"
            ? "Plan your day, track your progress and reflect in one private workspace."
            : "Plan your day, track your progress and reflect on what matters. All in one private workspace."}
        </p>
        <Actions />
      </div>
      {variant === "gravity" && <Gravity maps={config.maps} />}
      <a href="#showcase" className="scroll" aria-label="Scroll to showcase">
        <PlainIcon name="arrowDown" size={18} />
      </a>
    </section>
  );
}
function Closing({ variant }: { variant: Variant }) {
  return (
    <>
      <section className="closing" data-scene="0">
        <Sky />
        {variant !== "gravity" && <Planet />}
        <div className="closing-copy">
          <div
            className="symbol"
            data-scene={variant === "gravity" ? ".12" : undefined}
            aria-hidden="true"
          >
            {variant === "gravity" &&
              moons.map((moon, index) => (
                <i
                  key={moon.id}
                  data-tool={moon.id}
                  style={{ "--angle": index * 72 + 18 + "deg" } as React.CSSProperties}
                />
              ))}
          </div>
          <h2 className="display">
            {ending[variant][0]}
            <br />
            {ending[variant][1]}
          </h2>
          <Actions />
        </div>
      </section>
      <footer className="wrap">
        <div className="wordmark" data-scene="0" role="img" aria-label="Orbit Zone" />
        <div className="foot-links">
          <small>© 2026 Orbit Zone</small>
          <nav aria-label="Footer">
            <Navigation />
          </nav>
          <div>
            <a href="/sign-in">Sign in</a>
            <a href="/sign-up">Get started free</a>
          </div>
          <a href="#top" className="round" aria-label="Back to top">
            <PlainIcon name="arrowUp" size={19} />
          </a>
        </div>
        {variant === "gravity" && (
          <small className="credits">
            Earth and Moon maps adapted from{" "}
            <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noreferrer">
              Solar System Scope
            </a>{" "}
            ·{" "}
            <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">
              CC BY 4.0
            </a>
          </small>
        )}
      </footer>
    </>
  );
}

function Landing({
  variant,
  dark,
  toggle,
  replay,
}: {
  variant: Variant;
  dark: boolean;
  toggle: () => void;
  replay: number;
}) {
  const quiet = useInteractionReducedMotion();
  const [selection, select] = useState<Device | null>(null);
  const [target, setTarget] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  useStory(variant, quiet, replay);
  function activate(event: MouseEvent) {
    const anchor = (event.target as Element).closest("a");
    if (!anchor) return;
    const href = anchor.getAttribute("href")!;
    if (href === "/sign-in" || href === "/sign-up") {
      event.preventDefault();
      setTarget(href);
      dialog.current?.showModal();
      return;
    }
    if (href.startsWith("#")) {
      event.preventDefault();
      const section = document.getElementById(href.slice(1));
      if (!section) return;
      section.tabIndex = -1;
      section.focus({ preventScroll: true });
      requestAnimationFrame(() =>
        section.scrollIntoView({
          behavior: quiet ? "instant" : "smooth",
          block: href === "#player" ? "center" : "start",
        }),
      );
    }
  }
  return (
    <div className={`story ${variant}`} onClick={activate}>
      <a className="skip" href="#workspace">
        Skip to interactive demo
      </a>
      <Header dark={dark} toggle={toggle} glass={variant === "gravity"} />
      <main>
        <Opening variant={variant} />
        <Showcase media={config.media} quiet={quiet} selection={selection} choose={select} />
        {variant === "gravity" ? <Bento select={select} /> : <Features select={select} />}
        <Workspace />
        {variant !== "gravity" && <Tools />}
        <Questions />
      </main>
      <Closing variant={variant} />
      <dialog ref={dialog} aria-labelledby="handoff">
        <div className="symbol" />
        <h2 id="handoff">{target === "/sign-in" ? "Sign in" : "Create your free account"}</h2>
        <p>
          This preview stops before {target === "/sign-in" ? "sign-in" : "registration"}. No account
          information is collected.
        </p>
        <Button onClick={() => dialog.current?.close()}>Back to preview</Button>
      </dialog>
    </div>
  );
}

function Review() {
  const [variant, setVariant] = useState<Variant>(config.variant ?? "gravity");
  const [dark, setDark] = useState(true);
  const [clean, setClean] = useState(false);
  const [replay, setReplay] = useState(0);
  useLayoutEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);
  function restart(next: Variant) {
    window.scrollTo({ top: 0, behavior: "instant" });
    setVariant(next);
    setReplay((count) => count + 1);
  }
  return (
    <MotionConfig reducedMotion="user">
      <Landing
        key={variant}
        variant={variant}
        dark={dark}
        toggle={() => setDark(!dark)}
        replay={replay}
      />
      {!config.variant && (
        <aside className="compare" aria-label="Compare variants">
          {!clean && (
            <>
              {variants.map((name, index) => {
                const title = name[0].toUpperCase() + name.slice(1);
                return (
                  <button
                    key={name}
                    aria-label={"ABC"[index] + " " + title}
                    aria-pressed={name === variant}
                    onClick={() => restart(name)}
                  >
                    {"ABC"[index]}
                    <span> {title}</span>
                  </button>
                );
              })}
              <button
                aria-label="Replay entrance"
                title="Replay entrance"
                onClick={() => restart(variant)}
              >
                <PlainIcon name="rotateCcw" size={16} />
              </button>
            </>
          )}
          <button
            aria-label={clean ? "Show comparisons" : "Hide comparisons"}
            title={clean ? "Show comparisons" : "Hide comparisons"}
            onClick={() => setClean(!clean)}
          >
            <PlainIcon name={clean ? "layoutTemplate" : "minimize"} size={16} />
          </button>
        </aside>
      )}
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<Review />);
