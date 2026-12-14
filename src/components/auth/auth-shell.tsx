"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  createContext,
  startTransition,
  useContext,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useInteractionReducedMotion } from "@/components/ui-interaction-motion";
import { AuthLoading } from "./auth-loading";
import { OrbitLogo } from "./orbit-art";
import { playSweep } from "./play-sweep";
import { Stage } from "./stage";
import type { Task } from "./transition";

type Destination = "/sign-in" | "/sign-up";
const SwitchAccount = createContext<((href: Destination) => void) | null>(null);

/** Preserve normal link behaviour for modified clicks and when motion is disabled. */
export function AccountLink({ href, children }: { href: Destination; children: ReactNode }) {
  const navigate = useContext(SwitchAccount);
  return (
    <Link
      className="oz-link"
      href={href}
      onNavigate={(event) => {
        if (!navigate) return;
        event.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </Link>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const reduced = useInteractionReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const active = useRef<ReturnType<typeof playSweep> | null>(null);
  const [busy, setBusy] = useState(false);
  const route: Task =
    pathname === "/sign-up" ? "sign-up" : pathname === "/forgot-password" ? "reset" : "sign-in";
  const [task, showTask] = useOptimistic<Task>(route);
  const previous = useRef(route);

  useEffect(() => {
    const cancel = () => {
      active.current?.cancel();
      active.current = null;
      setBusy(false);
    };
    window.addEventListener("popstate", cancel);
    return () => {
      window.removeEventListener("popstate", cancel);
      active.current?.cancel();
    };
  }, []);
  useEffect(() => {
    if (reduced) active.current?.stop();
  }, [reduced]);

  // A route may stream its form after the wipe has already finished.
  useEffect(() => {
    const root = frame.current;
    if (busy || !root || previous.current === route) return;
    const focus = () => {
      const heading = root.querySelector<HTMLElement>(".oz-task h1");
      if (!heading) return;
      previous.current = route;
      observer.disconnect();
      if (!root.contains(document.activeElement)) heading.focus({ preventScroll: true });
      if (heading.getBoundingClientRect().top < 0) heading.scrollIntoView({ block: "center" });
    };
    const observer = new MutationObserver(focus);
    observer.observe(root, { childList: true, subtree: true });
    focus();
    return () => observer.disconnect();
  }, [busy, route]);

  function goBack() {
    // history.length includes forward entries. Navigation only sees same-origin pages.
    const { navigation } = window as Window & {
      navigation?: { canGoBack: boolean; entries(): unknown[] };
    };
    const hasPrevious =
      navigation && navigation.entries().length === window.history.length
        ? navigation.canGoBack
        : window.history.length > 1;
    if (hasPrevious) router.back();
    else router.replace("/");
  }

  function navigate(href: Destination) {
    if (active.current) return;
    const card = frame.current?.querySelector<HTMLElement>(".oz-card");
    if (!card) return router.push(href);
    setBusy(true);
    active.current = playSweep(
      card,
      href === "/sign-up",
      () => {
        // The optimistic side exists only for the lifetime of this navigation.
        startTransition(() => {
          showTask(href === "/sign-up" ? "sign-up" : "sign-in");
          router.push(href, { scroll: false });
        });
      },
      () => {
        active.current = null;
        setBusy(false);
      },
    );
  }

  return (
    <div className="oz-page">
      <div ref={frame} className="oz-frame">
        <Stage
          task={task}
          onBack={goBack}
          busy={busy}
          reduced={reduced}
          dark={resolvedTheme === "dark"}
          toggleTheme={setTheme}
          logo={
            <Link href="/" aria-label="Orbit Zone home">
              <OrbitLogo />
            </Link>
          }
        >
          <SwitchAccount.Provider value={reduced ? null : navigate}>
            {task === route ? children : <AuthLoading task={task} />}
          </SwitchAccount.Provider>
        </Stage>
      </div>
    </div>
  );
}
