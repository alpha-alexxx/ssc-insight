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

type BlockMetric = {
  top: number;
  height: number;
  offset: number;
  seen?: number;
  shift?: number;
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
    let lastIntro: number | undefined;
    let lastLeaving: number | undefined;
    const metrics = {
      height: window.innerHeight,
      inset: 0,
      heroHeight: 1,
      blocks: [] as BlockMetric[],
    };
    const measure = () => {
      metrics.height = window.innerHeight;
      metrics.inset = notch.offsetHeight;
      metrics.heroHeight = hero.offsetHeight || 1;
      metrics.blocks = blocks.map((block) => {
        let top = 0;
        for (
          let parent: HTMLElement | null = block;
          parent;
          parent = parent.offsetParent as HTMLElement | null
        )
          top += parent.offsetTop;
        return {
          top,
          height: block.offsetHeight,
          offset: Number(block.dataset.scene),
        };
      });
    };
    const redraw = () => {
      pending = 0;
      const { height, inset, heroHeight } = metrics;
      const scrollY = window.scrollY;
      const progress = quiet ? 0 : clamp(scrollY / heroHeight);
      blocks.forEach((block, index) => {
        const metric = metrics.blocks[index];
        if (!metric) return;
        const top = metric.top - scrollY;
        const { enter, exit } = visibility(
          top - inset,
          top + metric.height - inset,
          height - inset,
          metric.offset,
        );
        const amount = quiet ? 1 : Math.min(enter, exit);
        const shift = quiet ? 0 : exit - enter;
        if (metric.seen !== amount) {
          metric.seen = amount;
          block.style.setProperty("--seen", String(amount));
        }
        if (metric.shift !== shift) {
          metric.shift = shift;
          block.style.setProperty("--shift", String(shift));
        }
      });
      if (lastIntro !== entry) {
        lastIntro = entry;
        hero.style.setProperty("--intro", String(entry));
      }
      if (lastLeaving !== progress) {
        lastLeaving = progress;
        hero.style.setProperty("--leaving", String(progress));
      }
      if (progress < 1 && !document.hidden) artwork?.draw(progress * 1.56 + (entry - 1) * 0.62);
    };
    const queue = () => {
      if (!pending) pending = requestAnimationFrame(redraw);
    };
    const remeasure = () => {
      measure();
      queue();
    };
    const artwork = quiet ? null : planet?.(hero.querySelector("canvas")!, queue);
    const observer = new ResizeObserver(remeasure);
    observer.observe(root);
    observer.observe(hero);
    observer.observe(notch);
    for (const block of blocks) observer.observe(block);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", remeasure);
    document.addEventListener("visibilitychange", queue);
    cancelAnimationFrame(pending);
    measure();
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
      window.removeEventListener("resize", remeasure);
      document.removeEventListener("visibilitychange", queue);
      cancelAnimationFrame(pending);
    };
  }, [quiet, replay, planet]);
  return container;
}
