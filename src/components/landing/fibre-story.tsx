"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { Button } from "@/components/button";
import { Icon } from "@/components/icon";
import { ThemeToggle, type Theme } from "@/components/theme-toggle";
import {
  clamp,
  followScroll,
  SCROLL_UNIT,
  scrollForTime,
  STORY,
  storyTime,
  track,
} from "./fibre-story-core";
import type { FibreRenderer } from "./fibre-renderer";
import styles from "./fibre-landing.module.css";

const platformIn = track([
  [4.7, 0],
  [5.1, 1],
]);
const platformOut = track([
  [7, 0],
  [7.9, 1],
]);
const solutionIn = track([
  [14, 0],
  [14.5, 1],
]);
const solutionOut = track([
  [15.75, 0],
  [16.45, 1],
]);
const letters = "AEFMNPRSTVWXY";

/** One animation loop owns scroll, glyphs, DOM transforms and GPU rendering. */
export function FibreStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const root = rootRef.current!;
    const canvas = canvasRef.current!;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const panels = ["hero", "platform", "solution", "workspace"].map((id) =>
      root.querySelector<HTMLElement>(`[data-panel="${id}"]`)!,
    );
    const glyphs = Array.from(root.querySelectorAll<HTMLElement>("[data-scramble]")).map(
      (node) => ({
        node,
        text: node.textContent ?? "",
        panel: node.closest<HTMLElement>("[data-panel]")!.dataset.panel,
        delay: Number(node.dataset.delay ?? 0),
        last: "",
      }),
    );
    const nav = root.querySelector<HTMLElement>("[data-nav]")!;
    const progress = root.querySelector<HTMLElement>("[data-progress]")!;
    const chapter = root.querySelector<HTMLElement>("[data-chapter]")!;
    let renderer: FibreRenderer | null = null;
    let disposed = false,
      frame = 0,
      last = 0,
      intro = window.scrollY > 8 ? 3.1 : 0,
      ambient = 0;
    let smooth = window.scrollY / (window.innerHeight * SCROLL_UNIT),
      dirty = true,
      themeDirty = false,
      sizeDirty = false;
    let pendingFocus: HTMLElement | null = null,
      pendingTime = 0;
    let platformClock = 0,
      solutionClock = 0;
    const originalRestoration = history.scrollRestoration;
    history.scrollRestoration = "manual";
    const documentStyle = document.documentElement.style;
    const originalScrollbar = documentStyle.scrollbarWidth;
    const setPanel = (node: HTMLElement, opacity: number, y: number, rotate = 0) => {
      const visible = opacity > 0.015;
      node.style.opacity = String(opacity);
      node.style.transform = `translate3d(0,${y}px,0) rotateX(${rotate}deg)`;
      node.style.visibility = visible ? "visible" : "hidden";
      node.inert = !visible;
      node.setAttribute("aria-hidden", String(!visible));
    };
    const restore = () => {
      root.dataset.mode = "static";
      panels.forEach((node) => {
        node.removeAttribute("style");
        node.inert = false;
        node.removeAttribute("aria-hidden");
      });
      glyphs.forEach(({ node, text }) => {
        node.textContent = text;
        node.style.opacity = "1";
      });
      nav.style.opacity = "1";
      documentStyle.scrollbarWidth = originalScrollbar;
    };
    const tick = (now: number) => {
      frame = 0;
      if (disposed || document.hidden) return;
      const dt = last ? Math.min(64, now - last) : 16.67;
      last = now;
      const target = clamp(window.scrollY / (window.innerHeight * SCROLL_UNIT), 0, 18);
      if (!pausedRef.current) {
        intro += dt / 1000;
        ambient += dt / 1000;
      }
      smooth = pausedRef.current ? target : followScroll(smooth, target, dt);
      if (Math.abs(smooth - target) < 0.0001) smooth = target;
      const tau = storyTime(smooth);
      if (sizeDirty) {
        try {
          renderer?.resize();
        } catch {
          renderer?.dispose();
          renderer = null;
          root.dataset.webgl = "unavailable";
        }
        sizeDirty = false;
      }
      if (themeDirty) {
        renderer?.theme();
        themeDirty = false;
      }
      if (!pausedRef.current || dirty) {
        const h = window.innerHeight,
          heroExit = STORY.heroExit(tau),
          pIn = platformIn(tau),
          pOut = platformOut(tau),
          cIn = solutionIn(tau),
          cOut = solutionOut(tau),
          dash = STORY.dashboard(tau);
        setPanel(panels[0], 1 - heroExit, -heroExit * h * 0.75);
        setPanel(panels[1], pIn * (1 - pOut), -pOut * h * 0.4);
        setPanel(panels[2], cIn * (1 - cOut), -cOut * h * 0.45);
        setPanel(panels[3], clamp(dash * 2.5), (1 - dash) * h * 0.62, (1 - dash) * 48);
        nav.style.opacity = String(clamp((intro - 0.067) / 0.063));
        root.style.setProperty("--intro-copy", String(clamp((intro - 0.97) / 0.33)));
        root.style.setProperty(
          "--intro-primary",
          `${(1 - clamp((intro - 0.83) / 0.3)) ** 3 * 100}%`,
        );
        root.style.setProperty("--intro-secondary", String(clamp((intro - 1.17) / 0.13)));
        progress.style.transform = `scaleX(${smooth / 18})`;
        const index = tau < 4.7 ? 1 : tau < 9 ? 2 : tau < 18.55 ? 3 : 4;
        chapter.textContent = `0${index} / 04`;
        root.dataset.chapter = String(index);
        root.dataset.tau = tau.toFixed(3);
        if (tau >= 4.7 && tau < 7.9) platformClock += dt / 1000;
        else platformClock = 0;
        if (tau >= 14 && tau < 16.45) solutionClock += dt / 1000;
        else solutionClock = 0;
        for (const glyph of glyphs) {
          const clock =
            glyph.panel === "hero"
              ? intro - 0.13
              : glyph.panel === "platform"
                ? platformClock
                : solutionClock;
          const elapsed = pausedRef.current ? 100 : clock - glyph.delay;
          const text = Array.from(glyph.text)
            .map((letter, i) =>
              letter === " " || elapsed >= i * 0.028 + 0.07
                ? letter
                : elapsed < i * 0.028
                  ? " "
                  : letters[(i * 7 + Math.floor(now / 44)) % letters.length],
            )
            .join("");
          if (text !== glyph.last) {
            glyph.node.textContent = text;
            glyph.last = text;
          }
          glyph.node.style.opacity =
            elapsed < 0 ? "0" : elapsed < glyph.text.length * 0.028 ? ".65" : "1";
        }
        renderer?.render(tau, pausedRef.current ? 3.1 : intro, ambient);
        if (pendingFocus && Math.abs(tau - pendingTime) < 0.06) {
          pendingFocus.focus({ preventScroll: true });
          pendingFocus = null;
        }
        dirty = false;
      }
      if (!pausedRef.current || Math.abs(smooth - target) > 0.0001)
        frame = requestAnimationFrame(tick);
    };
    const schedule = () => {
      dirty = true;
      if (!frame && !media.matches && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const onResize = () => {
      sizeDirty = true;
      schedule();
    };
    const onVisibility = () => {
      last = 0;
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else schedule();
    };
    const onPause = () => {
      intro = Math.max(3.1, intro);
      schedule();
    };
    const onMotion = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      if (media.matches) {
        renderer?.dispose();
        renderer = null;
        restore();
      } else {
        root.dataset.mode = "story";
        documentStyle.scrollbarWidth = "none";
        intro = 3.1;
        schedule();
        loadRenderer();
      }
    };
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest<HTMLAnchorElement>("a[data-story-jump]");
      if (
        !anchor ||
        media.matches ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      )
        return;
      event.preventDefault();
      pendingTime = Number(anchor.dataset.storyJump);
      pendingFocus =
        root.querySelector<HTMLElement>(`${anchor.hash} [data-focus]`) ??
        root.querySelector<HTMLElement>(anchor.hash);
      history.replaceState(null, "", anchor.hash);
      window.scrollTo({
        top: scrollForTime(pendingTime) * window.innerHeight * SCROLL_UNIT,
        behavior: "instant",
      });
      schedule();
    };
    const onLost = (event: Event) => {
      event.preventDefault();
      renderer?.dispose();
      renderer = null;
      root.dataset.webgl = "unavailable";
    };
    const onRestored = () => {
      loadRenderer();
    };
    async function loadRenderer() {
      try {
        const { createFibreRenderer } = await import("./fibre-renderer");
        if (disposed || media.matches) return;
        renderer?.dispose();
        renderer = createFibreRenderer(canvas, root);
        root.dataset.webgl = renderer ? "ready" : "unavailable";
        schedule();
      } catch {
        root.dataset.webgl = "unavailable";
      }
    }
    if (media.matches) restore();
    else {
      root.dataset.mode = "story";
      documentStyle.scrollbarWidth = "none";
      const initialJump = Array.from(
        root.querySelectorAll<HTMLAnchorElement>("a[data-story-jump]"),
      ).find((a) => a.hash === location.hash);
      if (initialJump && location.hash) {
        smooth = scrollForTime(Number(initialJump.dataset.storyJump));
        window.scrollTo(0, smooth * window.innerHeight * SCROLL_UNIT);
        intro = 3.1;
      }
      schedule();
      loadRenderer();
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", onResize, { passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    media.addEventListener("change", onMotion);
    root.addEventListener("click", onClick);
    root.addEventListener("story-pause", onPause);
    canvas.addEventListener("webglcontextlost", onLost);
    canvas.addEventListener("webglcontextrestored", onRestored);
    const observer = new MutationObserver(() => {
      themeDirty = true;
      schedule();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme"],
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      renderer?.dispose();
      observer.disconnect();
      restore();
      history.scrollRestoration = originalRestoration;
      documentStyle.scrollbarWidth = originalScrollbar;
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      media.removeEventListener("change", onMotion);
      root.removeEventListener("click", onClick);
      root.removeEventListener("story-pause", onPause);
      canvas.removeEventListener("webglcontextlost", onLost);
      canvas.removeEventListener("webglcontextrestored", onRestored);
    };
  }, []);

  return (
    <div className={styles.landing} ref={rootRef}>
      <div className={styles.track} aria-hidden="true" />
      <div className={styles.stage}>
        <canvas className={styles.canvas} ref={canvasRef} aria-hidden="true" />
        <div className={styles.shade} aria-hidden="true" />
        {children}
      </div>
      <div className={styles.controls}>
        <span className={styles.chapter} data-chapter>
          01 / 04
        </span>
        <span className={styles.controlRule} />
        <Button
          className={styles.pause}
          variant="ghost"
          size="sm"
          aria-pressed={paused}
          onClick={() => {
            pausedRef.current = !paused;
            setPaused(!paused);
            rootRef.current?.dispatchEvent(new Event("story-pause"));
          }}
          icon={<Icon name={paused ? "play" : "pause"} size={13} animated={false} />}
        >
          {paused ? "Resume motion" : "Pause motion"}
        </Button>
        <ThemeToggle
          value={(resolvedTheme ?? "system") as Theme}
          onValueChange={setTheme}
          reveal={false}
        />
      </div>
      <div className={styles.progress} aria-hidden="true">
        <span data-progress />
      </div>
    </div>
  );
}
