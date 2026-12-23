"use client";
import { AskView } from "./ask-view";

/**
 * Client shell for `/ask`.
 *
 * The conversation is the workspace's single AI state (AiWorkspaceProvider,
 * mounted by the layout), so the transcript survives navigation. The account's
 * first name rides through for the greeting.
 */
export function AskRoute({
  firstName,
  storageEnabled,
}: {
  firstName?: string;
  storageEnabled: boolean;
}) {
  return (
    <div className="mx-auto flex h-full min-h-0 w-full max-w-[97.5rem] flex-1 flex-col">
      <AskView firstName={firstName} storageEnabled={storageEnabled} />
    </div>
  );
}
