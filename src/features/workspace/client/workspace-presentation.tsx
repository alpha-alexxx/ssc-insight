"use client";

import { createContext, useContext } from "react";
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

export { WorkspaceAskSidebarContext } from "@/components/ui/workspace-ask-sidebar";
export type {
  WorkspaceAskSidebar,
  WorkspaceContextSidebarPanel,
  WorkspaceContextSidebarView,
} from "@/components/ui/workspace-ask-sidebar";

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
