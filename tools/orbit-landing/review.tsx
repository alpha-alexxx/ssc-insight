import { useLayoutEffect, useRef, useState, type MouseEvent } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import { PlainIcon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import { OrbitLanding } from "@/components/landing/orbit/landing";
import { Sample } from "@/components/landing/orbit/sample";
import { LANDING_PLAN } from "@/components/landing/plan-data";
import type { Maps } from "@/components/landing/orbit/earth";
import type { Media } from "@/components/landing/orbit/showcase";
import { variants, type Variant } from "@/components/landing/orbit/timing";
import { Planet } from "./art";
import { Features, Tools } from "./sections";
import { planetFor } from "./story";
import "./review.css";

const config: { variant: Variant | null; media: Media; maps: Maps } = JSON.parse(
  document.getElementById("config")!.textContent!,
);
const planets = { eclipse: planetFor(false), trajectory: planetFor(true) };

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
  const [target, setTarget] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  function simulate(event: MouseEvent) {
    const href = (event.target as Element).closest("a")?.getAttribute("href");
    if (href !== "/sign-in" && href !== "/sign-up") return;
    event.preventDefault();
    setTarget(href);
    dialog.current?.showModal();
  }
  return (
    <div className="orbit-zone" onClick={simulate}>
      <OrbitLanding
        media={config.media}
        maps={config.maps}
        replay={replay}
        theme={
          <button
            className="round"
            aria-label={dark ? "Use light theme" : "Use dark theme"}
            onClick={toggle}
          >
            <PlainIcon name={dark ? "sun" : "moon"} size={19} />
          </button>
        }
        alternative={
          variant === "gravity"
            ? undefined
            : {
                variant,
                planet: planets[variant],
                hero: <Planet hero />,
                closing: <Planet />,
                features: (select) => <Features select={select} />,
                tools: <Tools />,
              }
        }
      >
        <Sample plan={LANDING_PLAN} />
      </OrbitLanding>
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
