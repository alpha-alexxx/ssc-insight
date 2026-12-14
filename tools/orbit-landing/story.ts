import { useLayoutEffect } from "react";
import { animate } from "motion";
import { createRenderer } from "./renderer";
import { clamp } from "@/components/landing/fibre-story-core";
import { visibility, type Variant } from "./timing";

function accent(element: HTMLElement) {
  const brush = document.createElement("canvas").getContext("2d")!;
  brush.fillStyle = getComputedStyle(element).color;
  brush.fillRect(0, 0, 1, 1);
  return Array.from(brush.getImageData(0, 0, 1, 1).data.slice(0, 3), (channel) => channel / 255);
}

export function useStory(variant: Variant, quiet: boolean, replay: number) {
  useLayoutEffect(() => {
    const root = document.querySelector<HTMLElement>(".story")!;
    const hero = root.querySelector<HTMLElement>(".opening")!;
    const notch = root.querySelector<HTMLElement>(".notch")!;
    const canvas = hero.querySelector("canvas")!;
    const blocks = [...root.querySelectorAll<HTMLElement>("[data-scene]")];
    const legacy = variant !== "gravity";
    let rendered = quiet || !legacy ? null : createRenderer(canvas);
    let pending = 0;
    let entry = quiet || window.scrollY > 20 ? 1 : 0;
    let previous = -5;
    let color = accent(canvas);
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
      const turn = progress * 1.56 + (entry - 1) * 0.62;
      if (rendered && turn !== previous && progress < 1 && !document.hidden) {
        const tilt = { eclipse: 0.43, gravity: 0.05, trajectory: 0.69 }[variant];
        rendered.draw(turn, tilt, variant === "trajectory" ? 1.11 : 0.63, color);
        previous = turn;
        canvas.dataset.ready = "true";
      }
    };
    const queue = () => {
      if (!pending) pending = requestAnimationFrame(redraw);
    };
    const resize = () => {
      const width = Math.min(
        1560,
        Math.round(canvas.clientWidth * Math.min(1.45, devicePixelRatio)),
      );
      const height = Math.round((width * canvas.clientHeight) / canvas.clientWidth);
      if (width && (canvas.width !== width || canvas.height !== height)) {
        canvas.width = width;
        canvas.height = height;
        previous = -5;
      }
      queue();
    };
    const lost = (event: Event) => {
      event.preventDefault();
      rendered = null;
      delete canvas.dataset.ready;
    };
    const restore = () => {
      rendered = createRenderer(canvas);
      previous = -5;
      queue();
    };
    const theme = new MutationObserver(() => {
      color = accent(canvas);
      previous = -5;
      queue();
    });
    theme.observe(document.documentElement, { attributeFilter: ["class"] });
    const observer = new ResizeObserver(resize);
    observer.observe(root);
    if (legacy) {
      observer.observe(canvas);
      canvas.addEventListener("webglcontextlost", lost);
      canvas.addEventListener("webglcontextrestored", restore);
    }
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", legacy ? resize : queue);
    document.addEventListener("visibilitychange", queue);
    if (legacy) resize();
    cancelAnimationFrame(pending);
    redraw();
    const intro =
      entry === 0
        ? animate(0, 1, {
            duration: variant === "gravity" ? 1.55 : 1.3,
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
      theme.disconnect();
      rendered?.dispose();
      if (legacy) delete canvas.dataset.ready;
      canvas.removeEventListener("webglcontextlost", lost);
      canvas.removeEventListener("webglcontextrestored", restore);
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", legacy ? resize : queue);
      document.removeEventListener("visibilitychange", queue);
      cancelAnimationFrame(pending);
    };
  }, [quiet, variant, replay]);
}
