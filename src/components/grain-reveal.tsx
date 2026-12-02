"use client";

/* ─────────────────────────────────────────────────────────
 * GRAIN REVEAL: the picture gathers from its own grains
 *
 * While your generation runs, a few neutral grains drift in the
 * well: no colours yet, because there are no pixels yet. When
 * the image is ready and loaded, it is cut into grains of its
 * real colours that swirl in from around their places, centre
 * first, and lock into the sharp picture. Sand away in reverse.
 *
 * Reading the colours needs a CORS-clean image (crossOrigin);
 * without it the picture sharpens out of a blur instead.
 * ───────────────────────────────────────────────────────── */

import * as React from "react";
import { clamp01, makeGrains, move, noise2, snapshot, type Grain, type Snapshot } from "./image-grains";
import { Announce, ErrorFace, ProgressTag, frameClass, rgba, useArrival, useNextFrame, useReducedMotion, useWaitCanvas, type RevealProps, type WaitPainter } from "./image-arrival";

export type { GenerationStatus, RevealLabels } from "./image-arrival";
export type GrainRevealProps = RevealProps;

const GATHER = 1500;

/* The wait: grains with no colour yet (there are no pixels yet) carried by a slow current that turns around the
 * middle of the frame, each leaving a short fading trail, so the field reads as moving sand rather than dots. */
const flowingGrains: WaitPainter = ({ ctx, w, h, colour }) => {
  const ink = rgba(colour("currentColor"));
  const count = Math.round(Math.min(1400, Math.max(260, (w * h) / 85)));
  const cx = w / 2;
  const cy = h * 0.46;
  const reach = Math.hypot(w, h) / 2;
  type P = { x: number; y: number; age: number; life: number; size: number; alpha: number; speed: number };
  const spawn = (p: P, anywhere: boolean) => {
    p.x = Math.random() * w;
    p.y = Math.random() * h;
    p.life = 2.4 + Math.random() * 3.2;
    p.age = anywhere ? Math.random() * p.life : 0;
    p.size = 0.8 + Math.random() * 0.9;
    p.alpha = 0.35 + Math.random() * 0.55;
    p.speed = 0.7 + Math.random() * 0.6;
    return p;
  };
  const grains = Array.from({ length: count }, () => spawn({ x: 0, y: 0, age: 0, life: 1, size: 1, alpha: 1, speed: 1 }, true));
  let last = -1;
  return (t) => {
    const dt = last < 0 ? 0 : Math.min(0.05, t - last);
    last = t;
    // Trails: fade what is there by a time-based amount, so 60 and 120 Hz screens leave the same length.
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = dt ? 1 - Math.pow(0.9, dt * 60) : 1;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = ink;
    const base = Math.min(w, h) * 0.075;
    for (const p of grains) {
      const dx = p.x - cx;
      const dy = p.y - cy;
      const r = Math.hypot(dx, dy) + 1;
      // The current: a noise field that drifts in time, plus a slow turn around the middle that is strongest halfway out.
      const a = noise2(p.x / w * 2.4 + t * 0.05, p.y / h * 2.8 - t * 0.035) * Math.PI * 4;
      const swirl = 0.9 * Math.sin(Math.min(1, r / reach) * Math.PI);
      const v = base * p.speed;
      p.x += (Math.cos(a) * v - (dy / r) * v * swirl) * dt;
      p.y += (Math.sin(a) * v + (dx / r) * v * swirl) * dt;
      p.age += dt;
      if (p.age > p.life || p.x < -2 || p.y < -2 || p.x > w + 2 || p.y > h + 2) spawn(p, false);
      ctx.globalAlpha = p.alpha * Math.sin(Math.PI * Math.min(1, p.age / p.life));
      ctx.fillRect(p.x, p.y, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  };
};

function drawGather(ctx: CanvasRenderingContext2D, shot: Snapshot, grains: Grain[], t: number) {
  ctx.clearRect(0, 0, shot.w, shot.h);
  const cw = shot.w / shot.cols;
  for (let i = 0; i < grains.length; i++) {
    const g = grains[i];
    // Every grain is home by t = 0.88, before the crossfade, so no seams show between them.
    const life = clamp01((t - g.release * 0.75) / 0.44);
    const m = move("gather", life, g.nx, g.ny, g.a, g.b);
    const s = Math.max(1.2, cw * 1.04 * m.scale);
    ctx.globalAlpha = m.alpha * (life > 0 ? 1 : 0.35);
    ctx.fillStyle = g.colours[0];
    ctx.fillRect(g.x + m.dx - s / 2, g.y + m.dy - s / 2, s, s);
  }
  // The last fifth crossfades into the sharp picture, so the grain grid never shows at rest.
  if (t > 0.8 && shot.sharp) {
    ctx.globalAlpha = clamp01((t - 0.8) / 0.2);
    ctx.drawImage(shot.sharp, 0, 0, shot.w, shot.h);
  }
  ctx.globalAlpha = 1;
}

export function GrainReveal({ src, status, progress, alt, crossOrigin, onReady, onRetry, labels, className, imgProps }: GrainRevealProps) {
  const reduced = useReducedMotion();
  const { phase, onLoad, onError, imageRef, finish } = useArrival(src, status, onReady);
  const figure = React.useRef<HTMLElement>(null);
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [plain, setPlain] = React.useState(false);
  if (phase === "waiting" && plain) setPlain(false);
  const revealing = phase === "revealing";
  const fadeIn = useNextFrame(revealing && plain);

  // Waiting: grains with no colour yet ride a slow current, only while the figure is on screen.
  const wait = useWaitCanvas(phase === "waiting", reduced, figure, flowingGrains);

  // Ready: gather the real grains, or sharpen out of a blur when the pixels can't be read.
  React.useLayoutEffect(() => {
    if (!revealing) return;
    const el = canvas.current;
    const box = figure.current;
    if (reduced || !el || !box) {
      const id = window.setTimeout(finish, 0);
      return () => window.clearTimeout(id);
    }
    const shot = snapshot(box);
    if (!shot.cells) {
      const id = window.setTimeout(() => setPlain(true), 0);
      const done = window.setTimeout(finish, 900);
      return () => {
        window.clearTimeout(id);
        window.clearTimeout(done);
      };
    }
    const grains = makeGrains(shot, "gather");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    el.width = Math.round(shot.w * dpr);
    el.height = Math.round(shot.h * dpr);
    const ctx = el.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = clamp01((now - start) / GATHER);
      drawGather(ctx, shot, grains, t);
      if (t < 1) frame = requestAnimationFrame(step);
      else finish();
    };
    // Paint the first frame now, before the browser paints, so the hand-over from the wait never shows an empty frame.
    step(start);
    return () => cancelAnimationFrame(frame);
  }, [revealing, reduced, finish]);

  const shown = phase === "shown" || (revealing && plain && fadeIn);
  return (
    <figure ref={figure} className={frameClass(`text-muted-foreground ${className ?? ""}`)} aria-busy={phase === "waiting"}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={imageRef}
          key={src}
          src={src}
          alt={alt}
          crossOrigin={crossOrigin}
          onLoad={onLoad}
          onError={onError}
          draggable={false}
          {...imgProps}
          className="absolute inset-0 size-full object-cover"
          style={{
            opacity: shown ? 1 : 0,
            filter: plain && revealing && !fadeIn ? "blur(12px)" : "blur(0px)",
            transition: plain && revealing ? "opacity 600ms ease-out, filter 900ms cubic-bezier(0.16,1,0.3,1)" : "none",
          }}
        />
      )}
      {phase === "waiting" && <canvas ref={wait} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />}
      {revealing && !plain && <canvas ref={canvas} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full" />}
      {phase === "waiting" && <ProgressTag progress={progress} label={labels?.generating ?? "Generating"} />}
      {phase === "error" && <ErrorFace labels={labels} onRetry={onRetry} />}
      <Announce phase={phase} labels={labels} />
    </figure>
  );
}
