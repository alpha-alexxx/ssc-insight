"use client";

import { useContext } from "react";
import { AiWorkspaceContext, type AiWorkspace } from "./ai-workspace-provider";

export function useAiWorkspace(): AiWorkspace {
  const value = useContext(AiWorkspaceContext);
  if (!value) throw new Error("useAiWorkspace must be used inside <AiWorkspaceProvider>");
  return value;
}
