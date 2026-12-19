import { createRenderer } from "./renderer";
import type { PlanetEffect } from "@/components/landing/orbit/story";

function accent(element: HTMLElement) {
  const brush = document.createElement("canvas").getContext("2d")!;
  brush.fillStyle = getComputedStyle(element).color;
  brush.fillRect(0, 0, 1, 1);
  return Array.from(brush.getImageData(0, 0, 1, 1).data.slice(0, 3), (channel) => channel / 255);
}

export function planetFor(trajectory: boolean): PlanetEffect {
  return (canvas, queue) => {
    let rendered = createRenderer(canvas);
    let previous = -5;
    let color = accent(canvas);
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
    observer.observe(canvas);
    canvas.addEventListener("webglcontextlost", lost);
    canvas.addEventListener("webglcontextrestored", restore);
    resize();
    return {
      draw(turn) {
        if (!rendered || turn === previous) return;
        rendered.draw(turn, trajectory ? 0.69 : 0.43, trajectory ? 1.11 : 0.63, color);
        previous = turn;
        canvas.dataset.ready = "true";
      },
      dispose() {
        observer.disconnect();
        theme.disconnect();
        rendered?.dispose();
        delete canvas.dataset.ready;
        canvas.removeEventListener("webglcontextlost", lost);
        canvas.removeEventListener("webglcontextrestored", restore);
      },
    };
  };
}
