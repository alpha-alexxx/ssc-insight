"use client";

import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/components/ui/class-names";
import { Icon } from "@/components/ui/icon";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { LiquidNav } from "@/components/ui/liquid-nav";
import { PageHeader } from "@/components/ui/page-header";
import { SettingsGuardProvider, useSettingsGuard } from "@/features/settings/client/settings-guard";
import {
  WorkspaceAskSidebarContext,
  type WorkspaceContextSidebarHost,
} from "@/features/workspace/client/workspace-presentation";
import { pageEnter, saveBarSpring, tabSwap } from "./_lib/motion-presets";
import { heldHistoryState, useLeaveGuard, type LeaveGuard } from "./use-leave-guard";
import {
  SETTINGS_SECTIONS as SETTINGS_SECTION_LIST,
  DEFAULT_SETTINGS_SECTION,
  isSettingsSection,
  resolveSettingsSection,
  type SettingsSection as SettingsSectionId,
} from "./sections";
import { PanelCard } from "./_lib/panel";
import { ExamsPanel } from "./exams-panel";
import { TargetsPanel } from "./targets-panel";
import { RemindersPanel } from "./reminders-panel";
import { DataPanel, type ExportState } from "./data-panel";
import { AboutPanel } from "./about-panel";
import { SecurityPanel } from "./security-panel";
import { ConnectionsPanel } from "./connections-panel";
import { AppearancePanel } from "@/features/settings/client/appearance-panel";
import { AiSettingsForm } from "@/features/ai/client/ai-settings-form";
import { AiKnowledgePanel } from "@/features/ai/client/ai-knowledge-panel";

/* ------------------------------------------------------------------ */
/*  Section registry                                                  */
/* ------------------------------------------------------------------ */

export const SETTINGS_SECTIONS = SETTINGS_SECTION_LIST;
export type SettingsSection = SettingsSectionId;

/* ------------------------------------------------------------------ */
/*  Root view                                                         */
/* ------------------------------------------------------------------ */

export interface SettingsViewProps {
  userName: string;
  userEmail: string;
  onDownload: (format: "json" | "csv", includeJournal?: boolean) => void;
  fileInput: React.ReactNode;
  backup: Omit<ReturnType<typeof import("./use-backup-import").useBackupImport>, "busy">;
  onOpenReplace: () => void;
  busy: boolean;
  exportState: ExportState;
}

export function SettingsView({
  userName,
  userEmail,
  onDownload,
  fileInput,
  backup,
  onOpenReplace,
  busy,
  exportState,
}: SettingsViewProps) {
  // The address is the one source of truth. `useSearchParams` reads the request
  // on the server and the live URL on the client, so the first paint agrees with
  // hydration, and a link to another section (the command palette, a prompt
  // elsewhere) lands on it even when Settings is already open.
  const section = resolveSettingsSection(useSearchParams().get("section"));

  const changeSection = useCallback((next: string) => {
    if (!isSettingsSection(next)) return;
    const url = new URL(window.location.href);
    if (next === DEFAULT_SETTINGS_SECTION) url.searchParams.delete("section");
    else url.searchParams.set("section", next);
    window.history.replaceState(heldHistoryState(), "", url);
  }, []);

  return (
    <SettingsGuardProvider section={section} onSectionChange={changeSection}>
      <SettingsBody
        section={section}
        userName={userName}
        userEmail={userEmail}
        onDownload={onDownload}
        fileInput={fileInput}
        backup={backup}
        onOpenReplace={onOpenReplace}
        busy={busy}
        exportState={exportState}
      />
    </SettingsGuardProvider>
  );
}

/* ------------------------------------------------------------------ */
/*  Body layout                                                       */
/* ------------------------------------------------------------------ */

function SettingsBody({
  section,
  userName,
  userEmail,
  onDownload,
  fileInput,
  backup,
  onOpenReplace,
  busy,
  exportState,
}: {
  section: SettingsSection;
  userName: string;
  userEmail: string;
  onDownload: (format: "json" | "csv", includeJournal?: boolean) => void;
  fileInput: React.ReactNode;
  backup: Omit<ReturnType<typeof import("./use-backup-import").useBackupImport>, "busy">;
  onOpenReplace: () => void;
  busy: boolean;
  exportState: ExportState;
}) {
  const reduce = useReducedMotion();
  const guard = useSettingsGuard();
  const setSidebarPanel = useContext(WorkspaceAskSidebarContext).setPanel;
  const isDirty = Boolean(guard.activeDraft?.isDirty);
  const leaving = useLeaveGuard(isDirty);
  const { requestSection } = guard;
  const sidebarNavigation = useCallback(
    ({ variant, close }: WorkspaceContextSidebarHost) => (
      <SettingsNav
        section={section}
        requestSection={(next) => {
          // The drawer covers the page it just changed, so it closes either way:
          // onto the new section, or onto the question about unsaved edits.
          close();
          requestSection(next);
        }}
        isDirty={isDirty}
        touch={variant === "mobile"}
      />
    ),
    [isDirty, requestSection, section],
  );

  useEffect(() => {
    setSidebarPanel({ view: "settings", content: sidebarNavigation });
    return () => setSidebarPanel(null);
  }, [setSidebarPanel, sidebarNavigation]);

  const activeMeta = useMemo(
    () => SETTINGS_SECTIONS.find((s) => s.id === section) ?? SETTINGS_SECTIONS[0],
    [section],
  );

  return (
    <motion.div
      {...(reduce ? {} : pageEnter)}
      className={cn("grid w-full min-w-0 max-w-full grid-cols-[minmax(0,1fr)] items-start")}
    >
      {/* ── Content column ── */}
      <div className={cn("min-w-0 max-w-full space-y-4")}>
        {/* One header for every section, and the page's only h1. The save bar
            below carries the dirty state. */}
        <PageHeader title={activeMeta.label} description={activeMeta.hint} />

        {/* Active panel */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={section}
            {...(reduce ? {} : tabSwap)}
            className={cn("min-w-0 max-w-full")}
          >
            {section === "exams" && <ExamsPanel />}
            {section === "targets" && <TargetsPanel busy={busy} />}
            {section === "reminders" && <RemindersPanel />}
            {section === "appearance" && <AppearancePanel />}
            {section === "ai" && (
              <div className="flex flex-col gap-4">
                <PanelCard icon="sparkles" title="Provider and key">
                  <AiSettingsForm showHeading={false} />
                </PanelCard>
                <PanelCard
                  icon="folder"
                  title="AI knowledge"
                  description="Opt-in sources for owner-scoped search with citations."
                >
                  <AiKnowledgePanel />
                </PanelCard>
              </div>
            )}
            {section === "security" && <SecurityPanel userName={userName} userEmail={userEmail} />}
            {section === "connections" && <ConnectionsPanel />}
            {section === "data" && (
              <DataPanel
                onDownload={onDownload}
                fileInput={fileInput}
                backup={backup}
                busy={busy}
                onOpenReplace={onOpenReplace}
                exportState={exportState}
              />
            )}
            {section === "about" && <AboutPanel userName={userName} userEmail={userEmail} />}
          </motion.div>
        </AnimatePresence>

        <SaveBar activeSectionLabel={activeMeta.label} />
      </div>
      <SettingsDiscardDialog leaving={leaving} />
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/*  Flat settings menu with the workspace liquid navigation           */
/* ------------------------------------------------------------------ */

const SETTINGS_ICON_TONE: Record<SettingsSection, string> = {
  exams: "text-chart-1",
  targets: "text-chart-2",
  reminders: "text-warning",
  appearance: "text-primary",
  ai: "text-chart-3",
  connections: "text-chart-4",
  security: "text-destructive",
  data: "text-success",
  about: "text-muted-foreground",
};

function SettingsNav({
  section,
  requestSection,
  isDirty,
  touch,
}: {
  section: SettingsSection;
  requestSection: (next: string) => void;
  isDirty: boolean;
  /** Phone drawer: every row is a full-height touch target. */
  touch: boolean;
}) {
  return (
    <LiquidNav
      active={section}
      color="var(--accent)"
      className="w-full"
      contentClassName="flex flex-col gap-0.5"
    >
      <nav aria-label="Settings sections">
        <ul className="flex flex-col gap-0.5">
          {SETTINGS_SECTIONS.map((item) => {
            const active = section === item.id;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  data-liquid-nav={item.id}
                  aria-current={active ? "page" : undefined}
                  onClick={() => requestSection(item.id)}
                  className={cn(
                    "focus-ring group grid w-full grid-cols-[0.875rem_minmax(0,1fr)_auto] items-center gap-x-2 rounded-[var(--radius-control)] px-2 text-left transition-[color,background-color] duration-200 motion-reduce:transition-none",
                    touch ? "h-11 text-sm" : "h-8 text-xs",
                    active
                      ? "font-semibold text-accent-foreground"
                      : "font-medium text-muted-foreground hover:bg-primary/[0.06] hover:text-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-3.5 shrink-0 place-items-center",
                      SETTINGS_ICON_TONE[item.id],
                    )}
                  >
                    <Icon name={item.icon} size={14} tone="current" />
                  </span>
                  <span className="min-w-0 truncate">{item.label}</span>
                  {active && isDirty ? (
                    <span className="grid place-items-center">
                      <span aria-hidden="true" className="size-1.5 rounded-full bg-warning" />
                      <span className="sr-only">Unsaved changes</span>
                    </span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      </nav>
    </LiquidNav>
  );
}

/* ------------------------------------------------------------------ */
/*  Sticky save bar                                                   */
/* ------------------------------------------------------------------ */

function SaveBar({ activeSectionLabel }: { activeSectionLabel: string }) {
  const guard = useSettingsGuard();
  const reduce = useReducedMotion();
  const draft = guard.activeDraft;
  const [saving, setSaving] = useState(false);

  const save = useCallback(async () => {
    if (!draft?.save || saving) return;
    setSaving(true);
    try {
      await draft.save();
    } finally {
      setSaving(false);
    }
  }, [draft, saving]);

  // ⌘S / Ctrl+S shortcut
  useEffect(() => {
    if (!draft?.isDirty) return;
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void save();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [draft?.isDirty, save]);

  return (
    <AnimatePresence initial={false}>
      {draft?.isDirty && (
        <motion.div
          key="settings-save-bar"
          initial={reduce ? false : { y: 80, opacity: 0, scale: 0.98 }}
          animate={{ y: 0, opacity: 1, scale: 1 }}
          exit={reduce ? undefined : { y: 80, opacity: 0, scale: 0.98 }}
          transition={saveBarSpring}
          className={cn("sticky bottom-4 z-30 mx-auto mt-6 max-w-3xl")}
        >
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-2xl",
              "border border-border bg-card px-4 py-3 text-card-foreground",
            )}
          >
            <div role="status" className={cn("flex items-center gap-3")}>
              <span aria-hidden="true" className={cn("size-2 shrink-0 rounded-full bg-warning")} />
              <div className={cn("text-sm")}>
                <span className={cn("font-medium text-foreground")}>Unsaved changes</span>
                <span className={cn("hidden text-muted-foreground sm:inline")}>
                  {" "}
                  in {activeSectionLabel}
                </span>
              </div>
            </div>

            <div className={cn("ml-auto flex items-center gap-2")}>
              <span className="hidden sm:block">
                <Kbd keys={["mod", "s"]} size="sm" />
              </span>
              <Button variant="ghost" size="sm" disabled={saving} onClick={() => draft.reset()}>
                Discard
              </Button>
              <Button
                size="sm"
                loading={saving}
                disabled={saving}
                icon={<Icon name="check" size={14} />}
                onClick={() => void save()}
              >
                Save changes
              </Button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/*  Discard confirmation dialog                                       */
/* ------------------------------------------------------------------ */

function SettingsDiscardDialog({ leaving }: { leaving: LeaveGuard }) {
  const guard = useSettingsGuard();
  const destination = leaving.asking
    ? "Leaving this section"
    : `Moving to ${SETTINGS_SECTIONS.find((s) => s.id === guard.pendingSection)?.label ?? "another section"}`;

  const keepEditing = () => {
    if (leaving.asking) leaving.stay();
    else guard.cancelDiscard();
  };
  const discard = () => {
    // Resets every draft; with no section pending it stays where it is.
    guard.confirmDiscard();
    if (leaving.asking) leaving.leave();
  };

  return (
    <Dialog
      open={guard.confirming || leaving.asking}
      onOpenChange={(open) => {
        if (!open) keepEditing();
      }}
    >
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>Discard unsaved changes?</DialogTitle>
          <DialogDescription>
            You have edits in this section that have not been saved. {destination} will discard
            them.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={keepEditing}>
            Keep editing
          </Button>
          <Button variant="destructive" onClick={discard}>
            Discard and continue
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
