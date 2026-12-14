import { animate } from "motion";
import { flushSync } from "react-dom";
import { curve, frameAt, SWEEP_MS, type Layout } from "./transition";

/** Both clips use the same clock, so resizing never interrupts a sweep. */
export function playSweep(
  card: HTMLElement,
  forward: boolean,
  swap: () => void,
  finish: () => void,
) {
  const edges = card.querySelectorAll<SVGPathElement>("[data-curve]");
  const setEdge = (right: boolean, coverage: number) => {
    for (const edge of edges) {
      edge.setAttribute("d", curve(edge.dataset.curve as Layout, right, coverage));
    }
  };
  let switched = false;
  function draw(progress: number) {
    if (progress >= 0.5 && !switched) {
      switched = true;
      flushSync(swap);
    }
    const frame = frameAt(progress);
    setEdge(switched ? forward : !forward, frame.coverage);
    card.style.setProperty("--title-in", String(frame.title));
    card.style.setProperty("--wipe", String(frame.coverage));
    card.style.setProperty("--fields-in", String(frame.fields));
    card.style.setProperty("--actions-in", String(frame.actions));
    card.style.setProperty("--art-in", String(frame.art));
    card.style.setProperty(
      "--advance",
      (forward ? 1 : -1) * (progress - Number(switched)) * 32 + "%",
    );
  }
  function reset() {
    setEdge(card.dataset.side === "right", 0);
    for (const key of ["wipe", "title-in", "fields-in", "actions-in", "art-in", "advance"])
      card.style.removeProperty("--" + key);
  }
  function complete() {
    if (!switched) swap();
    reset();
    finish();
  }
  const playback = animate(0, 1, {
    duration: SWEEP_MS / 1000,
    ease: "linear",
    onUpdate: draw,
    onComplete: complete,
  });
  return {
    stop() {
      playback.stop();
      complete();
    },
    cancel() {
      playback.stop();
      reset();
    },
  };
}
