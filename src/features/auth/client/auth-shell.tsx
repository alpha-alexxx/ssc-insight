"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useThemePrefs } from "@/components/ui/theme-style-provider";
import {
  useCallback,
  createContext,
  startTransition,
  useContext,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { AuthLoading } from "@/features/auth/client/auth-loading";
import { OrbitLogo } from "@/features/auth/client/orbit-art";
import { playSweep } from "@/features/auth/client/play-sweep";
import { Stage } from "@/features/auth/client/stage";
import type { Task } from "@/features/auth/client/transition";

type Destination = "/sign-in" | "/sign-up";
const SwitchAccount = createContext<((href: Destination) => void) | null>(null);

type InternalBack = { onBack: () => void; disabled: boolean };
const AuthBack = createContext<((back: InternalBack) => () => void) | null>(null);
const AuthStepFocus = createContext<((touched: boolean) => void) | null>(null);

/** Reset heading focus deliberately for an internal recovery step such as success. */
export function useAuthStepFocus() {
  return useContext(AuthStepFocus);
}

/** Give the prominent corner Back button the same one-step meaning as the active form. */
export function useInternalAuthBack(
  onBack: (() => void) | null,
  disabled = false,
  resetTouched = false,
) {
  const register = useContext(AuthBack);
  useEffect(
    () => (onBack && register ? register({ onBack, disabled }) : undefined),
    [onBack, disabled, register],
  );
  const attemptFocus = useContext(AuthStepFocus);
  useEffect(() => {
    if (resetTouched) attemptFocus?.(false);
  }, [attemptFocus, resetTouched]);
}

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
  const { resolvedMode, setMode } = useThemePrefs();
  const reduced = useInteractionReducedMotion();
  const frame = useRef<HTMLDivElement>(null);
  const attemptRef = useRef(false);
  const attemptFocus = useCallback((touched: boolean) => {
    attemptRef.current = touched;
  }, []);
  const active = useRef<ReturnType<typeof playSweep> | null>(null);
  const backPending = useRef(false);
  const backReset = useRef<number | null>(null);
  const backFallback = useRef<number | null>(null);
  const backCleanup = useRef<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);
  const [internalBack, setInternalBack] = useState<InternalBack | null>(null);
  const registerBack = useCallback((registration: InternalBack) => {
    setInternalBack(registration);
    return () => setInternalBack((current) => (current === registration ? null : current));
  }, []);
  const route: Task =
    pathname === "/sign-up" ? "sign-up" : pathname === "/forgot-password" ? "reset" : "sign-in";
  const [task, showTask] = useOptimistic<Task>(route);
  const previous = useRef(route);

  useEffect(() => {
    const cancel = () => {
      active.current?.cancel();
      active.current = null;
      backPending.current = false;
      if (backReset.current !== null) {
        window.clearTimeout(backReset.current);
        backReset.current = null;
      }
      backCleanup.current?.();
      backCleanup.current = null;
      if (backFallback.current !== null) {
        window.clearTimeout(backFallback.current);
        backFallback.current = null;
      }
      setBusy(false);
    };
    window.addEventListener("popstate", cancel);
    return () => {
      window.removeEventListener("popstate", cancel);
      if (backReset.current !== null) window.clearTimeout(backReset.current);
      backCleanup.current?.();
      if (backFallback.current !== null) window.clearTimeout(backFallback.current);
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
      if (attemptRef.current) return;
      attemptRef.current = true;
      const heading = root.querySelector<HTMLElement>(
        ".oz-task h1, .oz-panel .oz-step .oz-heading h1, .oz-card .oz-step .oz-heading h1",
      );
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
    if (backPending.current) return;
    backPending.current = true;
    backReset.current = window.setTimeout(() => {
      backPending.current = false;
      backReset.current = null;
    }, 1000);

    // Navigation sees same-origin entries. Cross-origin history stays opaque,
    // so an attempted traversal also watches for the browser actually leaving.
    const navigation = (window as Window & { navigation?: { canGoBack: boolean } }).navigation;
    if (navigation?.canGoBack) {
      window.history.back();
      return;
    }
    if (window.history.length <= 1) {
      router.replace("/");
      return;
    }

    let left = false;
    const leave = () => {
      left = true;
      backPending.current = false;
      backCleanup.current?.();
      backCleanup.current = null;
      if (backFallback.current !== null) {
        window.clearTimeout(backFallback.current);
        backFallback.current = null;
      }
    };
    const cleanup = () => {
      window.removeEventListener("beforeunload", leave);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("popstate", leave);
    };
    backCleanup.current = cleanup;
    window.addEventListener("beforeunload", leave, { once: true });
    window.addEventListener("pagehide", leave, { once: true });
    window.addEventListener("popstate", leave, { once: true });
    backFallback.current = window.setTimeout(() => {
      if (left) return;
      cleanup();
      backCleanup.current = null;
      backFallback.current = null;
      backPending.current = false;
      router.replace("/");
    }, 500);
    window.history.back();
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
        <AuthStepFocus.Provider value={attemptFocus}>
          <AuthBack.Provider value={registerBack}>
            <Stage
              task={task}
              onBack={internalBack ? internalBack.onBack : goBack}
              busy={busy || internalBack?.disabled === true}
              reduced={reduced}
              dark={resolvedMode === "dark"}
              toggleTheme={setMode}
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
          </AuthBack.Provider>
        </AuthStepFocus.Provider>
      </div>
    </div>
  );
}
