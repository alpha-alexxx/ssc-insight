import { useLayoutEffect, useRef } from "react";
import { animate } from "motion";
import { useInteractionReducedMotion } from "@/components/ui-interaction-motion";
import { clamp } from "@/components/landing/fibre-story-core";

function smooth(value: number) {
  const amount = clamp(value);
  return amount * amount * (3 - 2 * amount);
}

export function Glass({ open }: { open: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const quiet = useInteractionReducedMotion();
  const progress = useRef(0);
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
    const drop = header.querySelector<SVGSVGElement>(".drip")!;
    const menu = header.querySelector<HTMLElement>("#menu")!;
    const draw = (value: number) => {
      progress.current = value;
      const travel = smooth(value / 0.42),
        spread = smooth((value - 0.32) / 0.56);
      const center = trigger.offsetLeft + trigger.offsetWidth / 2;
      const neck = (1 - smooth((value - 0.16) / 0.18)) * 18;
      const distance = travel * 27;
      const radius = 12 * smooth(value / 0.19);
      drop.style.left = center + "px";
      drop.style.opacity = String(1 - smooth((value - 0.35) / 0.14));
      const stem = `M${-neck * 1.7} 0 Q${-neck * 0.48} 1 ${-radius} ${distance} a${radius} ${radius} 0 0 0 ${radius * 2} 0 Q${neck * 0.48} 1 ${neck * 1.7} 0Z`;
      drop.querySelector("path")!.setAttribute("d", neck > 0 ? stem : "M0 0");
      drop.querySelector("circle")!.setAttribute("cy", String(distance));
      drop.querySelector("circle")!.setAttribute("r", String(radius));
      const width = menu.offsetWidth,
        height = menu.offsetHeight;
      const left = (center - 12) * (1 - spread),
        right = (width - center - 12) * (1 - spread);
      const bottom = (height - 24) * (1 - smooth((value - 0.39) / 0.55));
      menu.style.clipPath =
        value === 1
          ? "none"
          : `inset(0px ${right}px ${bottom}px ${left}px round ${12 + spread * 14}px)`;
      menu.style.opacity = String(smooth((value - 0.29) / 0.12));
      menu.style.setProperty("--unfold", String(value));
      menu.style.visibility = value > 0 ? "visible" : "hidden";
    };
    const target = Number(open);
    if (quiet || progress.current === target) {
      draw(target);
      return;
    }
    const motion = animate(progress.current, target, {
      duration: (open ? 0.64 : 0.46) * Math.abs(target - progress.current),
      ease: "linear",
      onUpdate: draw,
    });
    return () => motion.stop();
  }, [open, quiet]);
  return (
    <>
      <div className="glass-film" aria-hidden="true" ref={ref}>
        <svg width="100%" height="100%">
          <path fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
      <svg className="drip" width="68" height="46" aria-hidden="true" viewBox="-34 0 68 46">
        <defs>
          <radialGradient id="liquid" cx="30%" cy="15%" r="86%">
            <stop stopColor="white" />
            <stop offset=".24" stopColor="var(--primary)" stopOpacity=".62" />
            <stop offset=".78" stopColor="var(--chrome)" />
            <stop offset="1" stopColor="var(--foreground)" stopOpacity=".72" />
          </radialGradient>
        </defs>
        <path fill="var(--chrome)" />
        <circle fill="url(#liquid)" />
      </svg>
    </>
  );
}
