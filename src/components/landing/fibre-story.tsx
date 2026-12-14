"use client";
import { useEffect, useRef, type ReactNode } from "react";
import { useTheme } from "next-themes";
import { ThemeToggle, type Theme } from "@/components/theme-toggle";
import { clamp, followScroll } from "./fibre-story-core";
import { FIBRE_CHAPTERS, chapterTime, assemblyProgress, locateChapter } from "./fibre-chapters";
import type { FibreRenderer } from "./fibre-renderer";
import { DemoProvider } from "./fibre-demo";
import styles from "./fibre-journey.module.css";

export function LandingTheme() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <ThemeToggle
      value={(resolvedTheme ?? "system") as Theme}
      onValueChange={setTheme}
      reveal={false}
    />
  );
}

/** Event-driven loop. Native scrolling owns position; layout owns centering. */
export function FibreStory({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const root = rootRef.current!;
    const canvas = canvasRef.current!;
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sections = FIBRE_CHAPTERS.map((c) => root.querySelector<HTMLElement>("#" + c.id)!);
    let renderer: FibreRenderer | null = null;
    let disposed = false,
      frame = 0,
      last = 0,
      intro = window.scrollY > 8 ? 3.1 : 0;
    let smooth = 3.2,
      sizeDirty = true,
      themeDirty = false;
    const header = root.querySelector<HTMLElement>("[data-header]")!;
    const menu = header.querySelector("details")!;
    const inset = () =>
      getComputedStyle(header).position === "sticky"
        ? header.getBoundingClientRect().bottom + 12
        : 0;
    const started = performance.now();
    const dismiss = (event: Event) => {
      if (!menu.contains(event.target as Node)) menu.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && menu.open) {
        menu.open = false;
        menu.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    const reset = () => {
      root.dataset.mode = "static";
      root.dataset.animating = "false";
      root.style.removeProperty("--assembly");
      sections.forEach((section) => {
        section.style.removeProperty("--reveal");
      });
    };
    const tick = (now: number) => {
      frame = 0;
      if (disposed || document.hidden) return;
      const dt = last ? Math.min(64, now - last) : 16.67;
      last = now;
      intro = Math.max(intro, Math.min(3.1, ((now - started) * 3.1) / 1500));
      const h = window.innerHeight;
      const boxes = sections.map((section) => section.getBoundingClientRect());
      const start = inset();
      const end = window.scrollY + h >= document.documentElement.scrollHeight - 2;
      const { index, progress } = locateChapter(boxes, start, end);
      root.dataset.chapter = String(index + 1);
      root.querySelector<HTMLElement>("[data-progress]")!.style.transform =
        "scaleX(" + (index + progress) / sections.length + ")";
      if (media.matches) return;
      for (const i of [1, 2, 3, 8])
        sections[i].style.setProperty("--reveal", String(clamp((h - boxes[i].top) / (h * 0.68))));
      // The workspace has its own background. Keep the GPU idle during demo interactions.
      if (FIBRE_CHAPTERS[index].id === "workspace") {
        smooth = chapterTime(index, progress);
        root.style.setProperty("--assembly", "1");
        root.dataset.animating = "false";
        last = 0;
        return;
      }
      const target = chapterTime(index, progress);
      // Section links can cross many chapters in one frame. Avoid replaying the entire journey.
      smooth = Math.abs(target - smooth) > 8 ? target : followScroll(smooth, target, dt);
      if (Math.abs(smooth - target) < 0.001) smooth = target;
      try {
        if (sizeDirty) {
          renderer?.resize();
          sizeDirty = false;
        }
        if (themeDirty) {
          renderer?.theme();
          themeDirty = false;
        }
        renderer?.render(smooth, intro, smooth * 0.55);
      } catch {
        renderer?.dispose();
        renderer = null;
        root.dataset.webgl = "unavailable";
      }
      root.style.setProperty(
        "--assembly",
        String(assemblyProgress(chapterTime(3, (h - boxes[4].top) / (h * 0.8)))),
      );
      root.dataset.tau = smooth.toFixed(3);
      const moving = intro < 3.1 || smooth !== target;
      root.dataset.animating = String(moving);
      if (moving) frame = requestAnimationFrame(tick);
      else last = 0;
    };
    const schedule = () => {
      if (!frame && !disposed && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const loadRenderer = async () => {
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
    };
    const motion = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      renderer?.dispose();
      renderer = null;
      if (media.matches) {
        reset();
        schedule();
      } else {
        root.dataset.mode = "story";
        intro = 3.1;
        schedule();
        void loadRenderer();
      }
    };
    const resize = () => {
      sizeDirty = true;
      schedule();
    };
    const visibility = () => {
      last = 0;
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else schedule();
    };
    const click = (event: MouseEvent) => {
      const anchor = (event.target as Element).closest<HTMLAnchorElement>("a[data-story-jump]");
      if (!anchor || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const section = sections.find((s) => "#" + s.id === anchor.hash);
      if (!section) return;
      event.preventDefault();
      menu.open = false;
      history.replaceState(null, "", anchor.hash);
      window.scrollTo({
        top: window.scrollY + section.getBoundingClientRect().top - inset(),
        behavior: "instant",
      });
      section.querySelector<HTMLElement>("[data-focus]")?.focus({ preventScroll: true });
      schedule();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      renderer?.dispose();
      renderer = null;
      root.dataset.webgl = "unavailable";
    };
    const restored = () => {
      void loadRenderer();
    };
    const observer = new MutationObserver(() => {
      themeDirty = true;
      schedule();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    const sizes = new ResizeObserver(resize);
    sections.forEach((section) => sizes.observe(section));
    if (media.matches) {
      reset();
      schedule();
    } else {
      root.dataset.mode = "story";
      schedule();
      void loadRenderer();
    }
    const initialSection = sections.find((section) => "#" + section.id === location.hash);
    if (initialSection) {
      window.scrollTo(0, window.scrollY + initialSection.getBoundingClientRect().top - inset());
      intro = 3.1;
      schedule();
    }
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", resize, { passive: true });
    document.addEventListener("visibilitychange", visibility);
    media.addEventListener("change", motion);
    root.addEventListener("click", click);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restored);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
      disposed = true;
      cancelAnimationFrame(frame);
      renderer?.dispose();
      observer.disconnect();
      sizes.disconnect();
      reset();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", visibility);
      media.removeEventListener("change", motion);
      root.removeEventListener("click", click);
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restored);
    };
  }, []);
  // Keep the public identity local so visiting / never changes workspace preferences.
  return (
    <div className={styles.landing} ref={rootRef} data-theme="blue" data-appearance="subtle">
      <canvas className={styles.canvas} ref={canvasRef} aria-hidden="true" />
      <DemoProvider>
        <div className={styles.content}>{children}</div>
      </DemoProvider>
      <div className={styles.progress} aria-hidden="true">
        <span data-progress />
      </div>
    </div>
  );
}
