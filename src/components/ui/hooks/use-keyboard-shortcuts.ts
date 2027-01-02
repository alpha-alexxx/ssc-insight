"use client";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Global keyboard shortcuts for SSC Insight.
 *
 * - `⌘K/Ctrl K` Open the search palette
 * - `n`         Add a new mock
 * - `g d`        Go to Dashboard
 * - `g h`        Go to Mock history
 * - `g c`        Go to Compare
 * - `g s`        Go to Settings
 * - `/`          Focus the first visible filter input (mock history search)
 * - `?`          Show keyboard shortcuts help (delegates to a custom event)
 * - `Esc`        Close any open dialog / clear shortcuts sequence
 *
 * Shortcuts stay quiet while typing, during IME composition, when another
 * handler already used the key, and while a modal is open. The two-key `g <x>`
 * sequence waits 800ms for the second key.
 *
 * The character keys can be turned off on this device (speech input and
 * one-switch users trigger them by accident); ⌘K uses a modifier and stays on.
 */

type Handlers = {
  onAddMock: () => void;
  onNavigate: (view: "dashboard" | "history" | "compare" | "settings") => void;
  onShowHelp?: () => void;
  onOpenSearch?: () => void;
};

/* ── The device preference ─────────────────────────────── */

const PREFERENCE_KEY = "ssc.shortcuts.characters";
const preferenceListeners = new Set<() => void>();
/** Holds the choice when the browser refuses storage, so it still works for the tab. */
let fallback = true;

function characterShortcutsEnabled(): boolean {
  try {
    const saved = window.localStorage.getItem(PREFERENCE_KEY);
    return saved === null ? fallback : saved !== "off";
  } catch {
    return fallback;
  }
}

export function setCharacterShortcutsEnabled(enabled: boolean): void {
  fallback = enabled;
  try {
    window.localStorage.setItem(PREFERENCE_KEY, enabled ? "on" : "off");
  } catch {
    // Private modes may refuse writes; the in-memory copy still applies.
  }
  preferenceListeners.forEach((listener) => listener());
}

function subscribeToPreference(listener: () => void) {
  preferenceListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    preferenceListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function useCharacterShortcutsEnabled(): boolean {
  return useSyncExternalStore(subscribeToPreference, characterShortcutsEnabled, () => true);
}

/* ── The listener ──────────────────────────────────────── */

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  // Menus and lists use letter keys to jump between their own rows.
  return target.isContentEditable || target.closest('[role="menu"], [role="listbox"]') !== null;
}

/** A modal owns the keyboard: a stray `n` must not navigate out from under it. */
function modalIsOpen(): boolean {
  return document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') !== null;
}

export function useKeyboardShortcuts(handlers: Handlers) {
  useEffect(() => {
    let gPressed = false;
    let gTimer: ReturnType<typeof setTimeout> | null = null;

    function clearSequence() {
      gPressed = false;
      if (gTimer) clearTimeout(gTimer);
      gTimer = null;
    }

    function onKey(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return;
      // Mod+K opens the search palette — checked before the mod-key
      // bail-out below, so a ⌘/Ctrl chord never falls through to the
      // single-key navigation handlers.
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!modalIsOpen()) handlers.onOpenSearch?.();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "Escape") {
        clearSequence();
        return;
      }
      if (
        event.repeat ||
        isTypingTarget(event.target) ||
        !characterShortcutsEnabled() ||
        modalIsOpen()
      ) {
        clearSequence();
        return;
      }

      // Two-key sequence `g <x>`.
      if (gPressed) {
        clearSequence();
        if (event.key === "d") {
          event.preventDefault();
          handlers.onNavigate("dashboard");
        } else if (event.key === "h") {
          event.preventDefault();
          handlers.onNavigate("history");
        } else if (event.key === "c") {
          event.preventDefault();
          handlers.onNavigate("compare");
        } else if (event.key === "s") {
          event.preventDefault();
          handlers.onNavigate("settings");
        }
        return;
      }

      if (event.key === "g") {
        gPressed = true;
        if (gTimer) clearTimeout(gTimer);
        gTimer = setTimeout(() => {
          gPressed = false;
        }, 800);
        return;
      }

      if (event.key === "n") {
        event.preventDefault();
        handlers.onAddMock();
      } else if (event.key === "/") {
        event.preventDefault();
        const filter = document.querySelector<HTMLInputElement>(
          'input[aria-label*="earch" i], input[placeholder*="earch" i]',
        );
        filter?.focus();
      } else if (event.key === "?") {
        event.preventDefault();
        handlers.onShowHelp?.();
      }
    }

    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (gTimer) clearTimeout(gTimer);
    };
  }, [handlers]);
}
