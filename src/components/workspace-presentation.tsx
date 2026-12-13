"use client";

import { createContext, useContext } from "react";

export type WorkspacePresentation = {
  immersive: boolean;
  focused: boolean;
  setFocused: (focused: boolean) => void;
};

export const WorkspacePresentationContext = createContext<WorkspacePresentation>({
  immersive: false,
  focused: false,
  setFocused: () => {},
});

/** Route-local presentation without moving or remounting workspace providers. */
export function useWorkspacePresentation() {
  return useContext(WorkspacePresentationContext);
}

/** Mount Storage controls inside the active navigation surface, including the phone drawer. */
export const StorageSlots = createContext<{
  links: HTMLDivElement | null;
  meter: HTMLDivElement | null;
  close: () => void;
}>({ links: null, meter: null, close: () => undefined });
