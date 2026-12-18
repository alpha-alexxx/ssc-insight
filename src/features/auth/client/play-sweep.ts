import { flushSync } from "react-dom";
import { cover, frameAt, SWEEP_MS } from "@/features/auth/client/transition";

/** Both clips use the same clock, so resizing never interrupts a sweep. */
export function playSweep(
  card: HTMLElement,
  forward: boolean,
  swap: () => void,
  finish: () => void,
) {
  const compact = card.querySelector<SVGPathElement>('[data-curve="compact"]');
  const compactActive =
    compact !== null &&
    card.dataset.layout !== "vertical" &&
    (card.dataset.layout === "compact" || card.clientWidth < 700);
  let switched = false;
  let done = false;
  let raf = 0;
  let elapsed = 0;
  let last: number | null = null;
  const written = new Map<string, string>();
  const put = (key: string, value: number | string) => {
    const text = String(value);
    if (written.get(key) === text) return;
    written.set(key, text);
    card.style.setProperty(key, text);
  };
  function draw(progress: number) {
    let swapped = false;
    if (progress >= 0.5 && !switched) {
      switched = true;
      swapped = true;
      flushSync(swap);
    }
    const frame = frameAt(progress);
    if (compactActive && compact) {
      compact.setAttribute("d", cover("compact", switched ? forward : !forward, frame.coverage));
    }
    put("--title-in", frame.title);
    put("--wipe", frame.coverage);
    put("--fields-in", frame.fields);
    put("--actions-in", frame.actions);
    put("--art-in", frame.art);
    put("--advance", `${(forward ? 1 : -1) * (progress - Number(switched)) * 32}%`);
    return swapped;
  }
  function reset() {
    if (compact) {
      compact.setAttribute("d", cover("compact", card.dataset.side === "right", 0));
    }
    for (const key of ["wipe", "title-in", "fields-in", "actions-in", "art-in", "advance"]) {
      card.style.removeProperty("--" + key);
    }
    written.clear();
  }
  function complete() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    if (!switched) {
      switched = true;
      swap();
    }
    reset();
    finish();
  }
  function tick(now: number) {
    if (done) return;
    if (last === null) last = now;
    elapsed += Math.min(40, Math.max(0, now - last));
    last = now;
    const progress = Math.min(1, elapsed / SWEEP_MS);
    const swapped = draw(progress);
    // Pause the timeline during a synchronous React swap instead of jumping ahead.
    if (swapped) last = performance.now();
    if (progress >= 1) complete();
    else raf = requestAnimationFrame(tick);
  }
  raf = requestAnimationFrame(tick);
  return {
    stop() {
      complete();
    },
    cancel() {
      if (done) return;
      done = true;
      cancelAnimationFrame(raf);
      reset();
    },
  };
}
