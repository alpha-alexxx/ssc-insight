import { useLayoutEffect, useRef } from "react";
import { animate } from "motion";
import { clamp } from "../fibre-story-core";
import { visibility } from "./timing";

export type PlanetEffect = (
  canvas: HTMLCanvasElement,
  queue: () => void,
) => {
  draw: (turn: number) => void;
  dispose: () => void;
};

export function useStory(quiet: boolean, replay: number, planet?: PlanetEffect) {
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const root = container.current!;
    const hero = root.querySelector<HTMLElement>(".opening")!;
    const notch = root.querySelector<HTMLElement>(".notch")!;
    const blocks = [...root.querySelectorAll<HTMLElement>("[data-scene]")];
    let pending = 0;
    let entry = quiet || window.scrollY > 20 ? 1 : 0;
    const redraw = () => {
      pending = 0;
      const height = window.innerHeight;
      const inset = notch.offsetHeight;
      const progress = quiet ? 0 : clamp(window.scrollY / hero.offsetHeight);
      const bounds = blocks.map((block) => {
        let top = -window.scrollY;
        for (
          let parent: HTMLElement | null = block;
          parent;
          parent = parent.offsetParent as HTMLElement | null
        )
          top += parent.offsetTop;
        return { top, bottom: top + block.offsetHeight };
      });
      blocks.forEach((block, index) => {
        const { top, bottom } = bounds[index];
        const offset = Number(block.dataset.scene);
        const { enter, exit } = visibility(top - inset, bottom - inset, height - inset, offset);
        const amount = quiet ? 1 : Math.min(enter, exit);
        block.style.setProperty("--seen", String(amount));
        block.style.setProperty("--shift", String(quiet ? 0 : exit - enter));
      });
      hero.style.setProperty("--intro", String(entry));
      hero.style.setProperty("--leaving", String(progress));
      if (progress < 1 && !document.hidden) artwork?.draw(progress * 1.56 + (entry - 1) * 0.62);
    };
    const queue = () => {
      if (!pending) pending = requestAnimationFrame(redraw);
    };
    const artwork = quiet ? null : planet?.(hero.querySelector("canvas")!, queue);
    const observer = new ResizeObserver(queue);
    observer.observe(root);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    document.addEventListener("visibilitychange", queue);
    cancelAnimationFrame(pending);
    redraw();
    const intro =
      entry === 0
        ? animate(0, 1, {
            duration: planet ? 1.3 : 1.55,
            ease: [0.4, 0, 0.15, 1],
            onUpdate(value) {
              entry = value;
              queue();
            },
          })
        : null;
    return () => {
      intro?.stop();
      observer.disconnect();
      artwork?.dispose();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      document.removeEventListener("visibilitychange", queue);
      cancelAnimationFrame(pending);
    };
  }, [quiet, replay, planet]);
  return container;
}
