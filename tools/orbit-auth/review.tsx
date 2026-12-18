import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { playSweep } from "@/features/auth/client/play-sweep";
import { MotionConfig } from "motion/react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Afterglow, type AfterglowHandle } from "@/features/auth/client/afterglow";
import { useAfterglowColors } from "@/features/auth/client/afterglow-light";
import { THEMES, DEFAULT_THEME, type ThemeId } from "@/platform/theme-style";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { SampleForm, screens, type Navigate } from "./sample-forms";
import { Stage } from "@/features/auth/client/stage";
import { switchesSides, taskOf, type Screen } from "./screens";
import type { Layout, Task } from "@/features/auth/client/transition";

const layouts = [
  { value: "desktop", label: "Desktop" },
  { value: "compact", label: "A · Compact" },
  { value: "vertical", label: "B · Vertical" },
  { value: "minimal", label: "C · Minimal" },
];
const example = "alex@example.com";
const phone = window.matchMedia("(max-width: 759px)");
const successScreens: Screen[] = ["success", "created", "changed"];

function Review() {
  const [layout, setLayout] = useState<Layout>(phone.matches ? "compact" : "desktop");
  const [palette, setPalette] = useState<ThemeId>(DEFAULT_THEME);
  const [dark, setDark] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const system = useInteractionReducedMotion();
  const reduced = quiet || system;
  const [clean, setClean] = useState(false);
  const [screen, setScreen] = useState<Screen>("sign-in");
  const previousPages = useRef<Task[]>([]);
  const [email, setEmail] = useState("");
  const [resetCode, setResetCode] = useState("123456");
  const [busy, setBusy] = useState(false);
  const frame = useRef<HTMLDivElement>(null);
  const glow = useRef<AfterglowHandle>(null);
  const colors = useAfterglowColors();
  const active = useRef<{ stop: () => void } | null>(null);
  const task = taskOf(screen);
  const [glowKey, setGlowKey] = useState(0);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = palette;
    root.classList.toggle("dark", dark);
  }, [dark, palette]);
  useLayoutEffect(() => {
    const adapt = () => {
      active.current?.stop();
      setLayout(phone.matches ? "compact" : "desktop");
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setClean(false);
    };
    phone.addEventListener("change", adapt);
    window.addEventListener("keydown", escape);
    return () => {
      phone.removeEventListener("change", adapt);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  useLayoutEffect(() => () => active.current?.stop(), []);
  useLayoutEffect(() => {
    if (reduced) active.current?.stop();
  }, [reduced]);

  function focusStep() {
    const next = frame.current?.querySelector<HTMLElement>(".oz-task h1");
    const target =
      frame.current?.querySelector<HTMLInputElement>(
        '.oz-task input[autocomplete="one-time-code"]',
      ) ?? next;
    target?.focus({ preventScroll: true });
    if (target && target.getBoundingClientRect().top < 0)
      target.scrollIntoView({ block: "center" });
  }

  function change(
    to: Screen,
    address?: string,
    code?: string,
    source: "controls" | "form" | "back" = "controls",
  ) {
    if (active.current) return;
    // Keep page navigation inside the offline preview, separate from local form steps.
    if (source !== "back" && taskOf(to) !== task) previousPages.current.push(task);
    if (successScreens.includes(screen)) setGlowKey((previous) => previous + 1);
    const card = frame.current!.querySelector<HTMLElement>(".oz-card")!;
    const swap = () => {
      setScreen(to);
      setEmail(
        address ??
          (["email", "reset-code", "totp", "password", "error"].includes(to) ? example : ""),
      );
      setResetCode(code ?? "123456");
    };
    const focus = () => {
      if (source !== "controls") requestAnimationFrame(focusStep);
    };
    if (reduced || to === screen) {
      swap();
      focus();
      return;
    }
    if (successScreens.includes(to) && glow.current) {
      void glow.current.play(swap).catch(swap);
      focus();
      return;
    }
    if (!switchesSides(screen, to) || layout === "minimal") {
      swap();
      focus();
      card
        .querySelector(".oz-task")
        ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, easing: "ease-out" });
      return;
    }
    setBusy(true);
    active.current = playSweep(card, to === "sign-up", swap, () => {
      active.current = null;
      setBusy(false);
      focus();
    });
  }
  const go: Navigate = (to, address, code) => change(to, address, code, "form");
  function back() {
    const previous = previousPages.current.pop();
    if (previous) change(previous, undefined, undefined, "back");
    else if (clean) setClean(false);
    else document.querySelector<HTMLSelectElement>(".screen-select select")?.focus();
  }
  const toggle = () => change(screen === "sign-in" ? "sign-up" : "sign-in");
  return (
    <MotionConfig reducedMotion={reduced ? "always" : "never"}>
      <div className="review" data-reduced={reduced} data-clean={clean}>
        {!clean && (
          <section className="review-bar" aria-label="Prototype controls">
            <SegmentedControl
              label="Layout"
              radius="rounded"
              className="layouts"
              value={layout}
              onValueChange={(v) => {
                active.current?.stop();
                setLayout(v as Layout);
              }}
              options={layouts}
            />
            <div className="review-nav">
              <label className="screen-select">
                <select
                  aria-label="Screen"
                  value={screen}
                  disabled={busy}
                  onChange={(event) => change(event.target.value as Screen)}
                >
                  {Object.entries(screens).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <PlainIcon name="chevronDown" size={14} />
              </label>
              <Button
                disabled={busy}
                variant="secondary"
                icon={<PlainIcon name="play" size={14} />}
                onClick={toggle}
              >
                {screen === "sign-in" ? "Play sign-up" : "Play sign-in"}
              </Button>
            </div>
            <div className="review-options">
              <div role="group" aria-label="Palette" className="swatches">
                {THEMES.map((theme) => (
                  <button
                    type="button"
                    key={theme.id}
                    data-theme={theme.id}
                    aria-label={theme.label}
                    title={theme.label}
                    aria-pressed={palette === theme.id}
                    onClick={() => setPalette(theme.id)}
                  >
                    <span>{palette === theme.id && <PlainIcon name="check" size={14} />}</span>
                  </button>
                ))}
              </div>
              <label className="reduced">
                <input
                  type="checkbox"
                  checked={reduced}
                  disabled={system}
                  onChange={(e) => setQuiet(e.target.checked)}
                />
                {system ? "Reduced by system" : "Reduce motion"}
              </label>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Hide preview controls"
                title="Hide preview controls"
                onClick={() => setClean(true)}
              >
                <PlainIcon name="maximize" />
              </Button>
            </div>
          </section>
        )}
        <div className={clean ? "oz-page" : "review-canvas"}>
          <div
            className={clean && layout === "desktop" ? "oz-frame" : "review-frame"}
            data-preview={layout}
            ref={frame}
          >
            <Stage
              layout={layout}
              task={task}
              busy={busy}
              dark={dark}
              onBack={back}
              toggleTheme={() => setDark(!dark)}
              reduced={reduced}
            >
              <Afterglow key={glowKey} ref={glow} colors={colors}>
                <div className="oz-content">
                  <SampleForm
                    key={screen}
                    screen={screen}
                    email={email}
                    resetCode={resetCode}
                    go={go}
                  />
                </div>
              </Afterglow>
            </Stage>
          </div>
        </div>
        <footer className="review-note">
          {clean ? (
            <Button
              size="icon"
              variant="secondary"
              aria-label="Show preview controls"
              title="Show preview controls"
              icon={<PlainIcon name="minimize" size={14} />}
              onClick={() => setClean(false)}
            />
          ) : (
            <>
              Interactive preview · Use sample details only. No email is sent and no account is
              created.
            </>
          )}
        </footer>
      </div>
    </MotionConfig>
  );
}
createRoot(document.getElementById("root")!).render(<Review />);
