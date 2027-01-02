import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { PlainIcon } from "@/components/ui/icon";
import { PageTransition } from "@/components/ui/page-transition";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { LINK_BUTTON } from "../atoms";
import { Sky } from "./sky";
import { Gravity } from "./gravity";
import { moons } from "./orbit";
import { Bento } from "./bento";
import { Glass } from "./glass";
import type { Maps } from "./earth";
import { Showcase, type Media } from "./showcase";
import { Workspace, Questions } from "./sections";
import { useStory, type PlanetEffect } from "./story";
import type { Device, Variant } from "./timing";
import "./base.css";
import "./sections.css";
import "./gravity.css";
import "./glass.css";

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
function Accounts({
  inGlassMenu = false,
  closing = false,
}: {
  inGlassMenu?: boolean;
  closing?: boolean;
}) {
  const signIn = (
    <Link href="/sign-in" className={inGlassMenu ? LINK_BUTTON.ghost : undefined}>
      Sign in
    </Link>
  );
  const signUp = (
    <Link href="/sign-up" className="join">
      {inGlassMenu || closing ? "Get started free" : "Get started"}
      {closing && <PlainIcon name="arrowRight" size={19} />}
    </Link>
  );
  return closing ? (
    <>
      {signUp}
      {signIn}
    </>
  ) : (
    <>
      {signIn}
      {signUp}
    </>
  );
}
function Header({ theme, glass }: { theme: ReactNode; glass: boolean }) {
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
        {theme}
        <div className="desktop">
          <Accounts />
        </div>
        <button
          ref={trigger}
          type="button"
          aria-label={menu ? "Close menu" : "Open menu"}
          aria-expanded={menu}
          aria-controls="menu"
          className="round mobile"
          onClick={() => setMenu(!menu)}
        >
          {glass ? (
            <span className="pour-burger" aria-hidden="true">
              <span className="pour-face" />
              <i className="pour-bar" />
              <i className="pour-bar" />
            </span>
          ) : (
            <PlainIcon name={menu ? "close" : "menu"} size={21} />
          )}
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
        <Accounts inGlassMenu={glass} />
      </nav>
    </header>
  );
}
function Actions() {
  return (
    <div className="actions">
      <Link className="join" href="/sign-up">
        Get started free <PlainIcon name="arrowRight" size={19} />
      </Link>
      <a href="#player">
        <span className="play-icon" aria-hidden="true" />
        Watch demo
      </a>
    </div>
  );
}
function Opening({ variant, maps, planet }: { variant: Variant; maps: Maps; planet?: ReactNode }) {
  return (
    <section className="opening" id="top">
      <Sky />
      {planet}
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
      {variant === "gravity" && <Gravity maps={maps} />}
      <a href="#showcase" className="scroll" aria-label="Scroll to showcase">
        <PlainIcon name="arrowDown" size={18} />
      </a>
    </section>
  );
}
function Closing({ variant, planet }: { variant: Variant; planet?: ReactNode }) {
  return (
    <section className="closing" data-scene="0">
      <Sky />
      {planet}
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
        <div className="actions">
          <Accounts closing />
        </div>
      </div>
    </section>
  );
}
function Footer({ variant }: { variant: Variant }) {
  return (
    <footer className="wrap">
      <div className="wordmark" data-scene="0" role="img" aria-label="Orbit Zone" />
      <div className="foot-links">
        <small>© 2026 Orbit Zone</small>
        <nav aria-label="Footer">
          <Navigation />
        </nav>
        <div>
          <Link href="/sign-in">Sign in</Link>
          <Link href="/sign-up">Get started free</Link>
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
  );
}

type Alternative = {
  variant: Exclude<Variant, "gravity">;
  planet: PlanetEffect;
  hero: ReactNode;
  closing: ReactNode;
  features: (select: (device: Device) => void) => ReactNode;
  tools: ReactNode;
};

export function OrbitLanding({
  media,
  maps,
  theme,
  children,
  replay = 0,
  alternative,
}: {
  media: Media;
  maps: Maps;
  theme: ReactNode;
  children: ReactNode;
  replay?: number;
  alternative?: Alternative;
}) {
  const variant = alternative?.variant ?? "gravity";
  const quiet = useInteractionReducedMotion();
  const [selection, select] = useState<Device | null>(null);
  const container = useStory(quiet, replay, alternative?.planet);

  function activate(event: MouseEvent) {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (!href?.startsWith("#")) return;
    const section = document.getElementById(href.slice(1));
    if (!section) return;
    event.preventDefault();
    const hadTabIndex = section.hasAttribute("tabindex");
    if (!hadTabIndex) {
      section.tabIndex = -1;
      section.addEventListener("blur", () => section.removeAttribute("tabindex"), { once: true });
    }
    section.focus({ preventScroll: true });
    requestAnimationFrame(() =>
      section.scrollIntoView({
        behavior: quiet ? "instant" : "smooth",
        block: href === "#player" ? "center" : "start",
      }),
    );
  }
  return (
    <div
      ref={container}
      className={`story ${variant}`}
      data-theme="blue"
      data-appearance="subtle"
      onClick={activate}
    >
      <a className="skip" href="#main-content">
        Skip to main content
      </a>
      <Header theme={theme} glass={variant === "gravity"} />
      <PageTransition>
        <main id="main-content" tabIndex={-1}>
          <Opening variant={variant} maps={maps} planet={alternative?.hero} />
          <Showcase media={media} quiet={quiet} selection={selection} choose={select} />
          {alternative ? alternative.features(select) : <Bento select={select} />}
          <Workspace>{children}</Workspace>
          {alternative?.tools}
          <Questions />
          <Closing variant={variant} planet={alternative?.closing} />
        </main>
        <Footer variant={variant} />
      </PageTransition>
    </div>
  );
}
