import { useState } from "react";
import type { DemoView } from "@/components/landing/fibre-demo";
import InteractiveDemo from "@/components/landing/fibre-demo-interactive";
import { LANDING_ATTEMPTS } from "@/components/landing/fixtures";
import type { LandingPlanData } from "../plan-facts";
import styles from "@/components/landing/fibre-journey.module.css";

export function Sample({
  initial = "performance",
  plan,
}: {
  initial?: DemoView;
  plan: LandingPlanData;
}) {
  const [view, setView] = useState(initial);
  return (
    <div
      className={styles.landing + " " + styles.orbitSample}
      role="group"
      aria-label="Orbit Zone sample workspace"
    >
      <div className={styles.demoHost}>
        <InteractiveDemo view={view} setView={setView} attempts={LANDING_ATTEMPTS} plan={plan} />
      </div>
    </div>
  );
}
