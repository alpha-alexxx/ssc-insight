import type { ComponentProps } from "react";
import { TODAY } from "./sample";

export function outsideJournal() {
  window.dispatchEvent(new Event("outside-journal"));
}

export default function OfflineLink({ href, ...props }: ComponentProps<"a">) {
  return (
    <a
      {...props}
      href="#"
      onClick={(event) => {
        event.preventDefault();
        if (href === "/journal") window.dispatchEvent(new Event("journal-home"));
        else outsideJournal();
      }}
    />
  );
}

export const usePathname = () => "/journal";
export const useQueryClient = () => ({});
export const useExamScope = () => ({ exams: { activeExamId: "cgl", activeTierId: "tier1" } });
export const switcherEntries = () => [{ key: "cgl:tier1", label: "SSC CGL · Tier 1" }];
export const authClient = { signOut: outsideJournal };
export const istTodayIso = () => TODAY;
export const putScopeRequest = outsideJournal;
export const analyticsKeys = {};
export const attemptKeys = {};
export const examsKeys = {};
