import { useId, useLayoutEffect, useRef } from "react";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { clamp } from "@/components/landing/fibre-story-core";

const MELT_END = 0.115;
const CROSS_START = 0.6;

type Direction = "open" | "close";

function smooth(value: number) {
  const amount = clamp(value);
  return amount * amount * (3 - 2 * amount);
}

// Monotonic spring response used while liquid is pulled back together.
function criticalSpring(value: number, rate = 4.8) {
  const s = clamp(value);
  if (s <= 0) return 0;
  if (s >= 1) return 1;
  const end = 1 - Math.exp(-rate) * (1 + rate);
  return (1 - Math.exp(-rate * s) * (1 + rate * s)) / end;
}

// Underdamped spring response for spreading liquid; it overshoots before settling exactly on 1.
function springEase(value: number, damping = 0.68, cycles = 0.8) {
  const s = clamp(value);
  if (s <= 0) return 0;
  if (s >= 1) return 1;
  const w = Math.PI * 2 * cycles;
  const wd = w * Math.sqrt(1 - damping * damping);
  const decay = Math.exp(-damping * w * s);
  const response = 1 - decay * (Math.cos(wd * s) + ((damping * w) / wd) * Math.sin(wd * s));
  const settle = smooth((s - 0.82) / 0.18);
  return response * (1 - settle) + settle;
}

function springStep(value: number, damping: number, cycles: number, opening: boolean) {
  return opening ? springEase(value, damping, cycles) : criticalSpring(value);
}

function springFade(value: number, opening: boolean) {
  return clamp(springStep(value, 0.75, 0.68, opening));
}

// A struck spring: starts at rest, dips inward, rebounds past the mark, and settles.
function springImpulse(value: number, damping = 0.32, cycles = 1.18) {
  const s = clamp(value);
  if (s <= 0 || s >= 1) return 0;
  const w = Math.PI * 2 * cycles;
  const wd = w * Math.sqrt(1 - damping * damping);
  const wave = (Math.exp(-damping * w * s) * Math.sin(wd * s)) / 0.61;
  return wave * (1 - smooth((s - 0.9) / 0.1));
}

// Smooth teardrop: a rounded bead at rest, a thin tail over a bulb when stretched.
function dropPath(top: number, bottom: number, half: number, waist: number) {
  const topY = -Math.max(0.5, top);
  const bottomY = Math.max(0.5, bottom);
  const span = Math.max(0.5, bottomY - topY);
  const halfW = Math.max(0.5, half);
  const waistW = clamp(waist, 0.35, halfW);
  const bulbY = bottomY - Math.min(halfW, span * 0.55);
  const neckY = topY + (bulbY - topY) * 0.66;
  const round = (value: number) => value.toFixed(2);
  return [
    `M0 ${round(topY)}`,
    `C ${round(waistW * 0.62)} ${round(topY)} ${round(waistW)} ${round(topY + (neckY - topY) * 0.52)} ${round(waistW)} ${round(neckY)}`,
    `C ${round(waistW)} ${round(neckY + (bulbY - neckY) * 0.55)} ${round(halfW)} ${round(bulbY - (bulbY - neckY) * 0.4)} ${round(halfW)} ${round(bulbY)}`,
    `C ${round(halfW)} ${round(bulbY + (bottomY - bulbY) * 0.62)} ${round(halfW * 0.55)} ${round(bottomY)} 0 ${round(bottomY)}`,
    `C ${round(-halfW * 0.55)} ${round(bottomY)} ${round(-halfW)} ${round(bulbY + (bottomY - bulbY) * 0.62)} ${round(-halfW)} ${round(bulbY)}`,
    `C ${round(-halfW)} ${round(bulbY - (bulbY - neckY) * 0.4)} ${round(-waistW)} ${round(neckY + (bulbY - neckY) * 0.55)} ${round(-waistW)} ${round(neckY)}`,
    `C ${round(-waistW)} ${round(topY + (neckY - topY) * 0.52)} ${round(-waistW * 0.62)} ${round(topY)} 0 ${round(topY)}`,
    "Z",
  ].join(" ");
}

export function Glass({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const quiet = useInteractionReducedMotion();
  const progress = useRef(0);
  const direction = useRef<Direction>("open");
  const crossed = useRef(false);
  const uid = useId().replace(/:/g, "");
  const fillId = `pour-fill-${uid}`;
  const rimId = `pour-rim-${uid}`;
  const shineId = `pour-shine-${uid}`;
  useLayoutEffect(() => {
    const film = ref.current!;
    const header = film.parentElement!;
    const nav = header.querySelector<HTMLElement>("nav.desktop")!;
    const links = [...nav.querySelectorAll("a")];
    const sections = links.map((link) => document.querySelector<HTMLElement>(link.hash)!);
    let pending = 0;
    const measure = () => {
      pending = 0;
      const current = sections.findLastIndex((section) => {
        const bounds = section.getBoundingClientRect();
        return bounds.top <= innerHeight * 0.4 && bounds.bottom > header.offsetHeight;
      });
      const link = links[current];
      if (link) {
        nav.style.setProperty("--spot", link.offsetLeft + "px");
        nav.style.setProperty("--spot-width", link.offsetWidth + "px");
      }
      links.forEach((item, index) => {
        if (index === current) item.setAttribute("aria-current", "location");
        else item.removeAttribute("aria-current");
      });
    };
    const queue = () => {
      if (!pending) pending = requestAnimationFrame(measure);
    };
    const resize = () => {
      const shoulder = parseFloat(getComputedStyle(header).getPropertyValue("--shoulder"));
      const radius = parseFloat(getComputedStyle(header).borderBottomLeftRadius);
      const width = film.offsetWidth,
        height = film.offsetHeight,
        right = width - shoulder;
      const path = `M0 0 Q${shoulder} 0 ${shoulder} ${shoulder} V${height - radius} a${radius} ${radius} 0 0 0 ${radius} ${radius} H${right - radius} a${radius} ${radius} 0 0 0 ${radius} ${-radius} V${shoulder} Q${right} 0 ${width} 0Z`;
      film.style.clipPath = 'path("' + path + '")';
      film.querySelector("path")!.setAttribute("d", path);
      queue();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(header);
    observer.observe(nav);
    window.addEventListener("scroll", queue, { passive: true });
    window.addEventListener("resize", queue);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", queue);
      window.removeEventListener("resize", queue);
      cancelAnimationFrame(pending);
    };
  }, []);
  useLayoutEffect(() => {
    const header = ref.current!.parentElement!;
    const trigger = header.querySelector<HTMLButtonElement>("button.mobile")!;
    const drop = header.querySelector<SVGSVGElement>(".pour-drop")!;
    const body = drop.querySelector<SVGGElement>(".pour-drop-body")!;
    const fill = drop.querySelector<SVGPathElement>(".pour-drop-fill")!;
    const rim = drop.querySelector<SVGPathElement>(".pour-drop-rim")!;
    const chroma = drop.querySelector<SVGPathElement>(".pour-drop-chroma")!;
    const chromaAlt = drop.querySelector<SVGPathElement>(".pour-drop-chroma-alt")!;
    const shine = drop.querySelector<SVGGElement>(".pour-drop-shine")!;
    const shineSpot = drop.querySelector<SVGEllipseElement>(".pour-drop-spot")!;
    const menu = header.querySelector<HTMLElement>("#menu")!;
    const blob = header.querySelector<HTMLDivElement>(".pour-liquid")!;
    const face = header.querySelector<HTMLSpanElement>(".pour-face")!;
    const bars = [...header.querySelectorAll<HTMLElement>(".pour-bar")];
    const items = [...menu.querySelectorAll<HTMLElement>("a")];
    const draw = (value: number, mode: Direction) => {
      const p = clamp(value);
      const opening = mode === "open";
      const closingCrossed = !opening && crossed.current;
      const headerBox = header.getBoundingClientRect();
      const triggerBox = trigger.getBoundingClientRect();
      const center = triggerBox.left - headerBox.left + triggerBox.width / 2;
      const buttonY = triggerBox.top - headerBox.top + triggerBox.height / 2;
      const width = menu.offsetWidth;
      const height = menu.offsetHeight;
      const menuTop = menu.offsetTop;
      const startRadius = 9;
      const cornerY = menuTop + startRadius;
      const originX = clamp(center - menu.offsetLeft, 18, width - 18);
      const spread = opening
        ? springEase((p - 0.46) / 0.24, 0.63, 0.78)
        : p >= 0.9
          ? 1
          : 1 - criticalSpring((0.9 - p) / 0.45);
      const over = Math.max(0, spread - 1);
      const scaleX = 1 + over * 0.6;
      const scaleY = 1 + over * 0.35;
      const startLeft = clamp(originX - startRadius, 0, width - startRadius * 2);
      const startRight = width - (startLeft + startRadius * 2);
      const startBottom = Math.max(0, height - startRadius * 2);
      const left = Math.max(0, startLeft * (1 - spread));
      const right = Math.max(0, startRight * (1 - spread));
      const bottom = Math.max(0, startBottom * (1 - spread));
      const radius = startRadius + (26 - startRadius) * Math.max(0, spread);
      const clip = `inset(0px ${right.toFixed(2)}px ${bottom.toFixed(2)}px ${left.toFixed(2)}px round ${radius.toFixed(2)}px)`;
      const spreadDone = opening ? p >= 0.7 : p >= 0.9;
      const settled = opening ? p >= 0.7 : p >= 0.9;
      const glass = opening
        ? springFade((p - 0.56) / 0.15, true)
        : criticalSpring((p - 0.88) / 0.12, 5.2);
      const transform = spreadDone ? "none" : `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      menu.style.transformOrigin = `${originX.toFixed(2)}px 0px`;
      menu.style.clipPath = spreadDone ? "none" : clip;
      menu.style.transform = transform;
      menu.style.opacity = String(clamp(glass));
      menu.style.visibility = p > 0.001 ? "visible" : "hidden";
      menu.style.pointerEvents = open && p > 0.62 ? "auto" : "none";
      menu.style.setProperty("--unfold", String(p));
      menu.style.setProperty("-webkit-backdrop-filter", settled ? "" : "none");
      menu.style.setProperty("backdrop-filter", settled ? "" : "none");

      blob.style.height = height + "px";
      blob.style.transformOrigin = `${originX.toFixed(2)}px 0px`;
      blob.style.clipPath = spreadDone ? "none" : clip;
      blob.style.transform = transform;
      const blobIn = opening
        ? springFade((p - 0.455) / 0.05, true)
        : criticalSpring((0.99 - p) / 0.1, 4.8);
      const blobOut = opening
        ? 1 - springFade((p - 0.7) / 0.12, true)
        : criticalSpring((p - 0.44) / 0.08, 4.8);
      const blobOpacity = clamp(blobIn * blobOut);
      blob.style.opacity = String(blobOpacity);
      blob.style.visibility = blobOpacity > 0.001 ? "visible" : "hidden";

      items.forEach((item, index) => {
        const start = 0.7 + index * 0.026;
        item.style.setProperty(
          "--item",
          String(springStep((p - start) / 0.12, 0.64, 0.72, opening)),
        );
      });

      const setMelt = () => {
        const melt = springEase(p / 0.11, 0.72, 0.8);
        const lineFade = 1 - smooth((p - 0.065) / 0.045);
        bars.forEach((bar, index) => {
          const side = index === 0 ? -1 : 1;
          const y = side * 4 * (1 - clamp(melt));
          const sx = 1 - 0.88 * clamp(melt);
          const sy = 1 + 0.35 * smooth(p / 0.095);
          bar.style.opacity = String(clamp(lineFade));
          bar.style.transform = `translateY(${y.toFixed(2)}px) rotate(0deg) scaleX(${sx.toFixed(3)}) scaleY(${sy.toFixed(3)})`;
        });
      };
      const hideBars = () => {
        bars.forEach((bar) => {
          bar.style.opacity = "0";
          bar.style.transform = "translateY(0px) rotate(0deg) scaleX(0.15) scaleY(1)";
        });
      };

      if (closingCrossed) {
        const unmelt = springEase((0.15 - p) / 0.15, 0.72, 0.65);
        bars.forEach((bar, index) => {
          const side = index === 0 ? -1 : 1;
          const rotation = side * 45 * (1 - unmelt);
          const y = side * 4 * unmelt;
          bar.style.opacity = "1";
          bar.style.transform = `translateY(${y.toFixed(2)}px) rotate(${rotation.toFixed(2)}deg) scaleX(1) scaleY(1)`;
        });
      } else if (p <= MELT_END) {
        setMelt();
      } else if (opening && p >= CROSS_START) {
        const cross = springEase((p - CROSS_START) / 0.13, 0.62, 0.78);
        const crossFade = springFade((p - CROSS_START) / 0.045, true);
        bars.forEach((bar, index) => {
          const side = index === 0 ? -1 : 1;
          const rotation = side * 45 * cross;
          const sx = 0.2 + 0.8 * cross;
          bar.style.opacity = String(crossFade);
          bar.style.transform = `translateY(0px) rotate(${rotation.toFixed(2)}deg) scaleX(${sx.toFixed(3)}) scaleY(1)`;
        });
      } else {
        hideBars();
      }
      if (opening && p >= CROSS_START) crossed.current = true;
      else if (p <= 0.001) crossed.current = false;

      const faceProgress = opening ? clamp(p / 0.17) : clamp((0.17 - p) / 0.17);
      const impulse = springImpulse(faceProgress);
      const faceScale = 1 - (opening ? 0.18 : 0.11) * impulse;
      face.style.transform = `scale(${faceScale.toFixed(4)})`;
      face.style.setProperty("--dip", clamp(impulse * 1.25).toFixed(3));

      let opacity = 0;
      let dropX = center;
      let dropY = buttonY;
      let dropTop = 13;
      let dropBottom = 14;
      let dropHalf = 13;
      let dropWaist = 11.5;
      if (opening) {
        const fadeIn = smooth((p - 0.012) / 0.035);
        const fadeOut = 1 - smooth((p - 0.525) / 0.06);
        opacity = p <= 0.012 || p >= 0.585 ? 0 : clamp(fadeIn * fadeOut);
        const emerge = springEase((p - 0.02) / 0.15, 0.62, 0.75);
        const size = 0.1 + 0.9 * emerge;
        const fall = criticalSpring((p - 0.31) / 0.19, 4.4);
        const stretch = criticalSpring((p - 0.31) / 0.14, 3.2);
        const fuse = criticalSpring((p - 0.48) / 0.105, 4.6);
        const hang = clamp((p - 0.16) / 0.17);
        const wobble =
          p > 0.16 && p < 0.32
            ? Math.exp(-hang * 2.2) * Math.sin(hang * Math.PI * 3.2) * smooth((p - 0.16) / 0.02)
            : 0;
        dropTop = 13 * size + 30 * stretch * (1 - 0.92 * fuse);
        dropBottom = 14 * size - 1.5 * stretch + 1.5 * fuse;
        dropHalf = (13 * size - 4.5 * stretch + 2.2 * fuse) * (1 + wobble * 0.03);
        dropWaist = Math.max(
          0.5,
          11.5 * size * (1 - 0.78 * stretch) * (1 - 0.8 * fuse) * (1 + wobble * 0.03),
        );
        dropTop *= 1 + wobble * 0.012;
        dropBottom *= 1 - wobble * 0.028;
        dropY = buttonY + (cornerY - buttonY) * fall + fuse * 2;
        dropX = center + wobble * 1.6;
      } else {
        const formFade = smooth((0.49 - p) / 0.05);
        const absorbFade = smooth((p - 0.08) / 0.05);
        opacity = p <= 0.08 || p >= 0.49 ? 0 : clamp(formFade * absorbFade);
        const bead = 0.15 + 0.85 * springEase((0.46 - p) / 0.1, 0.66, 0.7);
        const travel = criticalSpring((0.4 - p) / 0.18, 4.8);
        const absorb = criticalSpring((0.24 - p) / 0.14, 4.8);
        const pulse =
          criticalSpring((0.4 - p) / 0.09, 4.5) * (1 - criticalSpring((0.31 - p) / 0.08, 4.5));
        const scale = bead * (1 - 0.9 * absorb);
        dropTop = (12 + 10 * pulse) * scale;
        dropBottom = (12.5 - 2 * pulse) * scale;
        dropHalf = (12.5 - 2.2 * pulse) * scale;
        dropWaist = (10.5 - 5.5 * pulse) * scale;
        dropY = cornerY + (buttonY - cornerY) * travel;
      }
      if (opacity <= 0.002) {
        drop.style.visibility = "hidden";
        drop.style.opacity = "0";
      } else {
        drop.style.visibility = "visible";
        drop.style.opacity = String(clamp(opacity));
        body.setAttribute("transform", `translate(${dropX.toFixed(2)} ${dropY.toFixed(2)})`);
        const path = dropPath(dropTop, dropBottom, dropHalf, dropWaist);
        fill.setAttribute("d", path);
        rim.setAttribute("d", path);
        chroma.setAttribute("d", path);
        chromaAlt.setAttribute("d", path);
        const bulbCenter = dropBottom - Math.min(dropHalf, (dropBottom + dropTop) * 0.55);
        const shineY = bulbCenter - dropHalf * 0.32;
        shine.setAttribute(
          "transform",
          `translate(${(-dropHalf * 0.36).toFixed(2)} ${shineY.toFixed(2)})`,
        );
        shineSpot.setAttribute("rx", Math.max(1.1, dropHalf * 0.4).toFixed(2));
        shineSpot.setAttribute("ry", Math.max(0.9, dropHalf * 0.24).toFixed(2));
      }
    };
    const target = Number(open);
    if (quiet) {
      progress.current = target;
      direction.current = open ? "open" : "close";
      draw(target, direction.current);
      return;
    }
    if (progress.current === target) {
      draw(target, direction.current);
      return;
    }
    let mode = direction.current;
    if (open) {
      if (progress.current === 0 || mode === "open") mode = "open";
    } else if (progress.current >= 0.94) {
      progress.current = 1;
      mode = "close";
    } else if (mode !== "close") {
      mode = "open";
    }
    direction.current = mode;
    const start = progress.current;
    const duration = (mode === "open" ? 940 : 820) * Math.abs(target - start);
    const started = performance.now();
    let frame = 0;
    draw(start, mode);
    const tick = (now: number) => {
      const elapsed = clamp((now - started) / duration);
      if (elapsed >= 1) {
        progress.current = target;
        draw(target, mode);
        return;
      }
      const value = start + (target - start) * elapsed;
      progress.current = value;
      draw(value, mode);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [open, quiet]);
  useLayoutEffect(() => {
    const menu = ref.current?.parentElement?.querySelector<HTMLElement>("#menu");
    if (!menu) return;
    let value = 0;
    let target = 0;
    let velocity = 0;
    let frame = 0;
    let last = 0;
    const render = () => menu.style.setProperty("--glint", clamp(value).toFixed(3));
    const tick = (now: number) => {
      const dt = Math.min(32, Math.max(1, now - last)) / 1000;
      last = now;
      const acceleration = 260 * (target - value) - 32 * velocity;
      velocity += acceleration * dt;
      value += velocity * dt;
      render();
      if (Math.abs(target - value) > 0.001 || Math.abs(velocity) > 0.001) {
        frame = requestAnimationFrame(tick);
      } else {
        value = target;
        velocity = 0;
        render();
        frame = 0;
      }
    };
    const wake = () => {
      if (quiet) {
        value = target;
        velocity = 0;
        render();
        return;
      }
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    };
    const move = (event: PointerEvent) => {
      const bounds = menu.getBoundingClientRect();
      menu.style.setProperty("--glint-x", `${event.clientX - bounds.left}px`);
      menu.style.setProperty("--glint-y", `${event.clientY - bounds.top}px`);
    };
    const enter = (event: PointerEvent) => {
      move(event);
      target = 1;
      wake();
    };
    const leave = () => {
      target = 0;
      wake();
    };
    menu.addEventListener("pointerenter", enter);
    menu.addEventListener("pointermove", move);
    menu.addEventListener("pointerleave", leave);
    return () => {
      cancelAnimationFrame(frame);
      menu.removeEventListener("pointerenter", enter);
      menu.removeEventListener("pointermove", move);
      menu.removeEventListener("pointerleave", leave);
    };
  }, [quiet]);
  return (
    <>
      <div className="glass-film" aria-hidden="true" ref={ref}>
        <svg width="100%" height="100%">
          <path fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
      <div className="pour-liquid" aria-hidden="true" />
      <svg className="pour-drop" aria-hidden="true">
        <defs>
          <linearGradient id={fillId} x1="0.12" y1="0" x2="0.88" y2="1">
            <stop stopColor="white" stopOpacity="0.96" />
            <stop offset="0.18" stopColor="white" stopOpacity="0.62" />
            <stop offset="0.42" stopColor="var(--primary)" stopOpacity="0.92" />
            <stop offset="0.76" stopColor="var(--primary)" stopOpacity="0.85" />
            <stop offset="1" stopColor="var(--foreground)" stopOpacity="0.34" />
          </linearGradient>
          <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="1">
            <stop stopColor="white" stopOpacity="0.88" />
            <stop offset="0.36" stopColor="white" stopOpacity="0.14" />
            <stop offset="0.7" stopColor="var(--primary)" stopOpacity="0.78" />
            <stop offset="1" stopColor="white" stopOpacity="1" />
          </linearGradient>
          <radialGradient id={shineId}>
            <stop stopColor="white" stopOpacity="1" />
            <stop offset="0.46" stopColor="white" stopOpacity="0.58" />
            <stop offset="1" stopColor="white" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="pour-drop-body">
          <path className="pour-drop-fill" fill={`url(#${fillId})`} />
          <path
            className="pour-drop-chroma pour-drop-chroma-alt"
            fill="none"
            transform="translate(-.8 -.5)"
          />
          <path className="pour-drop-chroma" fill="none" transform="translate(.8 .6)" />
          <path className="pour-drop-rim" fill="none" stroke={`url(#${rimId})`} />
          <g className="pour-drop-shine">
            <ellipse className="pour-drop-spot" fill={`url(#${shineId})`} />
          </g>
        </g>
      </svg>
    </>
  );
}
