"use client";

import { createContext, useContext, type ReactNode } from "react";
import type { JournalLocation, JournalView } from "@/features/journal/location";

export type JournalNavigation = {
  selection: JournalLocation;
  today: string;
  navigate: (view: JournalView) => boolean;
};

export const JournalNavigationContext = createContext<
  (navigation: JournalNavigation | null) => void
>(() => undefined);

export type WorkspacePresentation = {
  immersive: boolean;
  focused: boolean;
  setFocused: (focused: boolean) => void;
};

export type WorkspaceContextSidebarView = "ask" | "settings";

export type WorkspaceContextSidebarHost = {
  variant: "desktop" | "mobile";
  /** Close the phone drawer. Does nothing in the docked panel. */
  close: () => void;
};

/** A route-owned navigation panel registered into the shared sidebar body. */
export type WorkspaceContextSidebarPanel = {
  view: WorkspaceContextSidebarView;
  /** A function receives the surface hosting it, so a choice can close the phone drawer. */
  content: ReactNode | ((host: WorkspaceContextSidebarHost) => ReactNode);
};

export type WorkspaceAskSidebar = {
  panel: WorkspaceContextSidebarPanel | null;
  setPanel: (panel: WorkspaceContextSidebarPanel | null) => void;
};

export const WorkspaceAskSidebarContext = createContext<WorkspaceAskSidebar>({
  panel: null,
  setPanel: () => undefined,
});

export const WorkspacePresentationContext = createContext<WorkspacePresentation>({
  immersive: false,
  focused: false,
  setFocused: () => {},
});

/** Route-local presentation without moving or remounting workspace providers. */
export function useWorkspacePresentation() {
  return useContext(WorkspacePresentationContext);
}

/** Mount Storage's folder links inside the active navigation surface, including the phone drawer. */
export const StorageSlots = createContext<{
  links: HTMLDivElement | null;
  close: () => void;
}>({ links: null, close: () => undefined });
