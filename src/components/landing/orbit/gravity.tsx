import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { PlainIcon } from "@/components/ui/icon";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { createMotionGovernor } from "@/platform/motion-governor";
import { createEarth, type Maps } from "./earth";
import { moons, moonPoint, orbitBounds } from "./orbit";

function Moon({
  index,
  active,
  pinned,
  show,
  hide,
  pin,
  unpin,
}: {
  index: number;
  active: boolean;
  pinned: boolean;
  show: (keyboard?: boolean) => void;
  hide: () => void;
  pin: () => void;
  unpin: () => void;
}) {
  const moon = moons[index];
  const anchor = useRef<HTMLButtonElement>(null);
  const label = "purpose-" + moon.id;
  const target = moon.device ? "#player" : "#features";
  return (
    <div
      className="moon-anchor"
      data-tool={moon.id}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") show();
      }}
      onPointerLeave={(event) => {
        if (event.pointerType !== "touch" && !anchor.current?.matches(":focus-visible")) hide();
      }}
    >
      <button
        ref={anchor}
        type="button"
        className="moon"
        aria-label={moon.title}
        aria-describedby={active && !pinned ? label : undefined}
        aria-pressed={pinned}
        data-active={active}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) show(true);
        }}
        onBlur={hide}
        onClick={pin}
      >
        <span className="lunar">
          <PlainIcon name={moon.icon} size={20} />
        </span>
      </button>
      <div
        id={label}
        role={pinned ? "region" : "tooltip"}
        aria-label={pinned ? moon.title : undefined}
        hidden={!active}
        data-pinned={pinned}
        className="moon-tip"
      >
        <strong>{moon.title}</strong>
        <span>{moon.description}</span>
        {pinned && (
          <a className="moon-tip-link" href={target} onClick={unpin}>
            Explore {moon.title.toLowerCase()}
            <PlainIcon name="arrowRight" size={14} />
          </a>
        )}
      </div>
    </div>
  );
}

export function Gravity({ maps }: { maps: Maps }) {
  const quiet = useInteractionReducedMotion();
  const field = useRef<HTMLDivElement>(null);
  const [paused, pause] = useState(false);
  const [pinned, pin] = useState<number | null>(null);
  const [hovered, hover] = useState<number | null>(null);
  const current = pinned ?? hovered;
  const stopped = useRef(false);
  const held = useRef(false);
  const resume = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    stopped.current = paused;
    held.current = current !== null;
    resume.current();
  }, [paused, current]);
  useEffect(() => {
    if (current === null) return;
    function dismiss(event: Event) {
      if (event instanceof KeyboardEvent && event.key !== "Escape") return;
      if (event.type === "pointerdown" && (event.target as Element).closest(".moon-anchor")) return;
      pin(null);
      hover(null);
    }
    document.addEventListener("keydown", dismiss);
    document.addEventListener("pointerdown", dismiss);
    return () => {
      document.removeEventListener("keydown", dismiss);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [current]);
  useLayoutEffect(() => {
    const root = field.current!;
    const canvas = root.querySelector("canvas")!;
    const track = root.querySelector("path")!;
    const buttons = [...root.querySelectorAll<HTMLElement>(".moon-anchor")];
    let bounds = orbitBounds(root.clientWidth, innerHeight);
    let render: Awaited<ReturnType<typeof createEarth>>;
    let lifetime = new AbortController();
    let qualityScale = 1;
    let staticMotion = false;
    let visible = false,
      previous = 0,
      pending = 0,
      time = 0,
      orbit = 0,
      ratio = 1,
      scrolledAt = 0;
    const governor = createMotionGovernor({
      onQualityChange(quality) {
        root.dataset.motionQuality = quality;
        if (quality === "reduced") {
          qualityScale = 0.62;
          const width = root.clientWidth;
          const height = root.clientHeight;
          ratio = Math.min(devicePixelRatio || 1, 1.5, 1024 / width) * qualityScale;
          canvas.width = Math.round(width * ratio);
          canvas.height = Math.round(height * ratio);
          return;
        }
        staticMotion = true;
      },
    });
    const onScroll = () => {
      scrolledAt = performance.now();
    };
    function frame(now: number) {
      pending = 0;
      if (!visible || document.hidden) return;
      // Keep the compositor free while the page is scrolling; the globe and
      // moons resume on the first idle frame once the scroll settles.
      if (now - scrolledAt < 140) {
        governor.reset();
        previous = now;
        if (!quiet && !stopped.current && !staticMotion && (render || !held.current))
          pending = requestAnimationFrame(frame);
        return;
      }
      const active = !quiet && !stopped.current;
      if (active) {
        const quality = governor.sample(now);
        if (quality === "static") {
          staticMotion = true;
          render?.(time, bounds.crest * ratio, bounds.radius * ratio);
          return;
        }
      } else {
        governor.reset();
      }
      const elapsed =
        previous && !stopped.current && !quiet ? Math.min(80, now - previous) / 1000 : 0;
      previous = now;
      time += elapsed;
      if (!held.current) orbit += elapsed;
      buttons.forEach((button, index) => {
        const { left, top } = moonPoint(
          bounds,
          ((index - 2) * Math.PI * 2) / moons.length + (Math.max(0, orbit - 1.55) * Math.PI) / 44,
        );
        button.style.setProperty("--across", left + "px");
        button.style.setProperty("--down", top + "px");
      });
      render?.(time, bounds.crest * ratio, bounds.radius * ratio);
      if (active && !staticMotion && (render || !held.current))
        pending = requestAnimationFrame(frame);
    }
    function schedule() {
      if (staticMotion) return;
      governor.reset();
      previous = 0;
      if (!pending && visible && !document.hidden) pending = requestAnimationFrame(frame);
    }
    resume.current = schedule;
    function resize() {
      const width = root.clientWidth,
        height = root.clientHeight;
      bounds = orbitBounds(width, innerHeight);
      ratio = Math.min(devicePixelRatio || 1, 1.5, 1024 / width) * qualityScale;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      root.style.setProperty("--radius", bounds.radius + "px");
      root.style.setProperty("--crest", bounds.crest + "px");
      root.style.setProperty("--lowest", bounds.lowest + "px");
      track.setAttribute(
        "d",
        Array.from({ length: 241 }, (_, step) => {
          const point = moonPoint(bounds, (Math.PI * step) / 120);
          return (step ? "L" : "M") + (width / 2 + point.left) + " " + point.top;
        }).join("") + "Z",
      );
      schedule();
    }
    const saveData = Boolean(
      (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData,
    );
    const useWebgl = !quiet && !saveData;
    function lose(event: Event) {
      event.preventDefault();
      lifetime.abort();
      render = undefined;
    }
    function start() {
      if (!useWebgl) return;
      lifetime = new AbortController();
      const { signal } = lifetime;
      createEarth(canvas, maps, signal)
        .then((draw) => {
          if (!signal.aborted) {
            render = draw;
            schedule();
          }
        })
        .catch(() => {
          if (!signal.aborted) lifetime.abort();
        });
    }
    const size = new ResizeObserver(resize);
    const view = new IntersectionObserver((entries) => {
      visible = entries[entries.length - 1].isIntersecting;
      if (!visible) {
        pin(null);
        hover(null);
      }
      schedule();
    });
    view.observe(root);
    size.observe(root);
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", schedule);
    if (useWebgl) {
      canvas.addEventListener("webglcontextlost", lose);
      canvas.addEventListener("webglcontextrestored", start);
    }
    resize();
    start();
    return () => {
      cancelAnimationFrame(pending);
      lifetime.abort();
      delete root.dataset.motionQuality;
      size.disconnect();
      view.disconnect();
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", schedule);
      if (useWebgl) {
        canvas.removeEventListener("webglcontextlost", lose);
        canvas.removeEventListener("webglcontextrestored", start);
      }
    };
  }, [maps, quiet]);
  return (
    <div
      className="universe"
      ref={field}
      style={{ "--craters": "url(" + maps.moon + ")" } as CSSProperties}
    >
      <div className="world" aria-hidden="true">
        <canvas />
        <div className="still-earth" style={{ backgroundImage: "url(" + maps.day + ")" }} />
      </div>
      <svg className="rail" width="100%" height="100%" aria-hidden="true">
        <path fill="none" stroke="currentColor" />
      </svg>
      <div className="satellites" role="group" aria-label="Explore Orbit Zone tools">
        {moons.map((moon, index) => (
          <Moon
            key={moon.id}
            index={index}
            active={current === index}
            pinned={pinned === index}
            show={(keyboard) => {
              if (keyboard) pin(null);
              if (pinned === null || keyboard) hover(index);
            }}
            hide={() => hover((value) => (value === index ? null : value))}
            pin={() => {
              hover(null);
              pin(pinned === index ? null : index);
            }}
            unpin={() => {
              hover(null);
              pin(null);
            }}
          />
        ))}
      </div>
      {!quiet && (
        <button
          className="round orbit-toggle"
          type="button"
          onClick={() => pause(!paused)}
          aria-label={paused ? "Resume orbit animation" : "Pause orbit animation"}
        >
          <PlainIcon name={paused ? "play" : "pause"} size={16} />
        </button>
      )}
    </div>
  );
}
