"use client";

import { useRef, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { useThemePrefs } from "@/components/ui/theme-style-provider";
import { MotionConfig, useInView } from "motion/react";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import type { LandingPlanData } from "../plan-facts";
import { OrbitLanding } from "./landing";
import "@fontsource/anton/latin-400.css";
import "./brand.css";

const Sample = dynamic(() => import("./sample").then((module) => module.Sample), {
  loading: () => <p role="status">Loading sample workspace…</p>,
});

const maps = {
  day: "/orbit-zone/landing/day.webp",
  clouds: "/orbit-zone/landing/clouds.webp",
  night: "/orbit-zone/landing/night.webp",
  ocean: "/orbit-zone/landing/ocean.webp",
  moon: "/orbit-zone/landing/moon.webp",
};

const media = {
  phone: { poster: "/orbit-zone/landing/phone.png", clip: "/orbit-zone/landing/phone.mp4" },
  tablet: { poster: "/orbit-zone/landing/tablet.png", clip: "/orbit-zone/landing/tablet.mp4" },
  computer: {
    poster: "/orbit-zone/landing/computer.png",
    clip: "/orbit-zone/landing/computer.mp4",
  },
};

function StudyDemo({ plan }: { plan: LandingPlanData }) {
  const host = useRef<HTMLDivElement>(null);
  const nearby = useInView(host, { once: true, margin: "800px 0px" });
  return (
    <div ref={host} className="study-demo">
      {nearby && <Sample plan={plan} />}
      <noscript>Enable JavaScript to try the interactive workspace.</noscript>
    </div>
  );
}

const subscribe = () => () => {};

export function GravityHome({ plan }: { plan: LandingPlanData }) {
  const { resolvedMode, setMode } = useThemePrefs();
  const hydrated = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const light = hydrated && resolvedMode === "light";
  return (
    <MotionConfig reducedMotion="user">
      <div className={light ? "orbit-zone" : "orbit-zone dark"}>
        <OrbitLanding
          maps={maps}
          media={media}
          theme={
            <ThemeToggle
              value={light ? "light" : "dark"}
              defaultValue="dark"
              onValueChange={setMode}
              reveal={false}
              className="[&_button]:size-11 [&_button]:shadow-none"
            />
          }
        >
          <StudyDemo plan={plan} />
        </OrbitLanding>
      </div>
    </MotionConfig>
  );
}
