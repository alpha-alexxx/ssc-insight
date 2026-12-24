"use client";

import { createContext, type ReactNode } from "react";

export type WorkspaceContextSidebarView = "ask" | "settings";

/** A route-owned navigation panel registered into the shared sidebar body. */
export type WorkspaceContextSidebarPanel = {
  view: WorkspaceContextSidebarView;
  content: ReactNode;
};

export type WorkspaceAskSidebar = {
  panel: WorkspaceContextSidebarPanel | null;
  setPanel: (panel: WorkspaceContextSidebarPanel | null) => void;
  open: boolean;
  toggle: () => void;
  openSearch: () => void;
};

export const WorkspaceAskSidebarContext = createContext<WorkspaceAskSidebar>({
  panel: null,
  setPanel: () => undefined,
  open: false,
  toggle: () => undefined,
  openSearch: () => undefined,
});
