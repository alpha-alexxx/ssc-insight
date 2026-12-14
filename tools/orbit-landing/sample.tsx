import { useState } from "react";
import type { DemoView } from "@/components/landing/fibre-demo";
import InteractiveDemo from "@/components/landing/fibre-demo-interactive";
import { LANDING_ATTEMPTS } from "@/components/landing/fixtures";
import { LANDING_PLAN } from "@/components/landing/plan-data";
import styles from "@/components/landing/fibre-journey.module.css";

export function Sample({ initial = "performance" }: { initial?: DemoView }) {
  const [view, setView] = useState(initial);
  return (
    <div className={styles.landing} role="group" aria-label="Orbit Zone sample workspace">
      <style>{`
        .${styles.workspaceBrand} {display:none}
        .${styles.workspaceSidebar}::before {
          content:""; height:38px; background:var(--horizontal) 8px center/auto 100% no-repeat;
        }
        @media (max-width:900px) {
          .${styles.workspaceHeader} > span {
            font-size:0; width:118px; height:34px; background:var(--horizontal) left center/contain no-repeat;
          }
        }
      `}</style>
      <div className={styles.demoHost}>
        <InteractiveDemo
          view={view}
          setView={setView}
          attempts={LANDING_ATTEMPTS}
          plan={LANDING_PLAN}
        />
      </div>
    </div>
  );
}
