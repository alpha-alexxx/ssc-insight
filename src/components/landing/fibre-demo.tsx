"use client";
import { Component, createContext, useContext, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { Button } from "@/components/ui/button";
import type { AnalyticsAttempt } from "@/features/attempts/domain";
import type { LandingPlanData } from "./plan-facts";
import styles from "./fibre-journey.module.css";

export type DemoView = "results" | "performance" | "plan";
const DemoContext = createContext<{
  view: DemoView | null | undefined;
  select: (view: DemoView | null) => void;
} | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [view, select] = useState<DemoView | null>();
  return <DemoContext.Provider value={{ view, select }}>{children}</DemoContext.Provider>;
}
export function DemoLink({
  view = "results",
  children,
  className,
}: {
  view?: DemoView;
  children: ReactNode;
  className?: string;
}) {
  const demo = useContext(DemoContext)!;
  return (
    <a
      className={className}
      href="#workspace"
      data-story-jump
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) demo.select(view);
      }}
    >
      {children}
    </a>
  );
}
const InteractiveDemo = dynamic(() => import("./fibre-demo-interactive"), {
  loading: () => (
    <p className={styles.demoLoading} role="status">
      Opening your sample workspace…
    </p>
  ),
});
class DemoBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className={styles.demoLoading}>
        <p role="alert">The demo couldn’t open. Check your connection and reload to try again.</p>
        <Button onClick={() => location.reload()}>Reload page</Button>
      </div>
    ) : (
      this.props.children
    );
  }
}
export function FibreDemo({
  children,
  attempts,
  plan,
}: {
  children: ReactNode;
  attempts: readonly AnalyticsAttempt[];
  plan: LandingPlanData;
}) {
  const { view, select } = useContext(DemoContext)!;
  return (
    <div className={styles.demoHost}>
      <div className={styles.demoInvitation}>
        <span>Sample data · Nothing is saved</span>
        {view ? (
          <Button
            variant="outline"
            onClick={() => {
              select(null);
              document
                .querySelector<HTMLElement>("#workspace [data-focus]")
                ?.focus({ preventScroll: true });
            }}
          >
            Back to overview
          </Button>
        ) : (
          <DemoLink className={styles.primary}>Open demo</DemoLink>
        )}
      </div>
      {view !== undefined && (
        <div hidden={!view}>
          <DemoBoundary>
            <InteractiveDemo
              view={view ?? "results"}
              setView={select}
              attempts={attempts}
              plan={plan}
            />
          </DemoBoundary>
        </div>
      )}
      {!view && children}
      <noscript>Enable JavaScript to interact with this sample workspace.</noscript>
    </div>
  );
}
