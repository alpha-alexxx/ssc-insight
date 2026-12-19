"use client";

import { useEffect, useState } from "react";

const SPLASH_MESSAGES = [
  "We’re securely confirming your session.",
  "Your notes, plans, and progress stay private while we check.",
  "There’s nothing to press. We’ll open your workspace automatically.",
  "Thanks for waiting. A secure start keeps your study space safe.",
] as const;

/** The full-screen start while the private workspace remains unmounted. */
export function WorkspaceSplash() {
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer = 0;

    const start = () => {
      window.clearInterval(timer);
      setMessageIndex(0);
      if (!reducedMotion.matches) {
        // The logo morph runs for 12 seconds, so four reassuring captions keep pace with it.
        timer = window.setInterval(
          () => setMessageIndex((current) => (current + 1) % SPLASH_MESSAGES.length),
          3_000,
        );
      }
    };

    start();
    reducedMotion.addEventListener("change", start);
    return () => {
      window.clearInterval(timer);
      reducedMotion.removeEventListener("change", start);
    };
  }, []);

  return (
    <main className="grid min-h-svh bg-background px-5 py-10 text-foreground">
      <section
        aria-busy="true"
        aria-labelledby="workspace-splash-title"
        className="m-auto flex w-full max-w-xl flex-col items-center text-center"
      >
        <div className="w-full max-w-[22rem]">
          <div aria-hidden="true" className="motion-reduce:hidden">
            <div className="aspect-[149/97] w-full bg-[url('/orbit-zone/access-splash-light.svg')] bg-contain bg-center bg-no-repeat dark:hidden" />
            <div className="hidden aspect-[149/97] w-full bg-[url('/orbit-zone/access-splash-dark.svg')] bg-contain bg-center bg-no-repeat dark:block" />
          </div>
          <div
            aria-hidden="true"
            className="hidden aspect-[149/97] w-full place-items-center motion-reduce:grid"
          >
            <div className="size-20 bg-[url('/orbit-zone/symbol-ink.svg')] bg-contain bg-center bg-no-repeat dark:invert" />
          </div>
        </div>

        <p className="mt-7 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-primary">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-primary motion-safe:animate-pulse"
          />
          Secure access
        </p>
        <h1
          id="workspace-splash-title"
          className="mt-3 font-serif text-3xl font-semibold text-balance text-foreground sm:text-4xl"
        >
          Getting your workspace ready
        </h1>
        <div className="mt-3 flex min-h-14 max-w-md items-start justify-center">
          <p aria-hidden="true" className="text-sm leading-relaxed text-muted-foreground">
            {SPLASH_MESSAGES[messageIndex]}
          </p>
          <p role="status" className="sr-only">
            We’re securely confirming your session. Your workspace will open automatically.
          </p>
        </div>
      </section>
    </main>
  );
}
