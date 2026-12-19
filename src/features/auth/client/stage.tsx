import { useId, type CSSProperties, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { PlainIcon } from "@/components/ui/icon";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { OrbitArt, OrbitLogo, Sky } from "@/features/auth/client/orbit-art";
import { cover, type Layout, type Task } from "@/features/auth/client/transition";

const greetings = {
  "sign-in": ["Welcome back", "Pick up where you left off."],
  "sign-up": ["Start your orbit", "Plan your day. Track your progress."],
  reset: ["Back to your orbit", "Your workspace will be here when you return."],
};

export function Stage({
  task,
  layout,
  logo = <OrbitLogo />,
  children,
  dark,
  onBack,
  toggleTheme,
  reduced,
  busy,
}: {
  task: Task;
  layout?: Layout;
  logo?: ReactNode;
  children: ReactNode;
  dark: boolean;
  onBack: () => void;
  toggleTheme: (theme: "light" | "dark" | "system") => void;
  reduced: boolean;
  busy: boolean;
}) {
  const mask = useId();
  const right = task === "sign-up";
  const [title, line] = greetings[task];
  return (
    <main
      id="main-content"
      className="oz-card"
      data-layout={layout}
      data-task={task}
      data-side={right ? "right" : "left"}
    >
      {layout !== "minimal" && (
        <>
          <svg width="0" height="0" className="absolute" aria-hidden="true">
            <defs>
              <clipPath id={mask} clipPathUnits="objectBoundingBox">
                <path data-curve="desktop" d={cover("desktop", false, 0)} />
              </clipPath>
              <clipPath id={mask + "-phone"} clipPathUnits="objectBoundingBox">
                <path
                  data-curve={layout === "vertical" ? "vertical" : "compact"}
                  d={cover(layout === "vertical" ? "vertical" : "compact", right, 0)}
                />
              </clipPath>
            </defs>
          </svg>
          <div
            className="oz-panel"
            aria-hidden="true"
            style={
              {
                "--desktop-clip": `url(#${mask})`,
                "--phone-clip": `url(#${mask}-phone)`,
              } as CSSProperties
            }
          >
            <Sky />
            <div className="oz-cover" />
          </div>
          <div aria-hidden="true" className="oz-scenery">
            <OrbitArt recovery={task === "reset"} />
          </div>
        </>
      )}
      <Button
        className="oz-back"
        size="icon"
        variant="secondary"
        type="button"
        aria-label="Back"
        disabled={busy}
        onClick={onBack}
      >
        <PlainIcon name="arrowLeft" size={18} />
      </Button>
      <div className="oz-brand" inert={busy}>
        {logo}

        <div className="oz-greeting">
          <p>{title}</p>
          <span>{line}</span>
        </div>
      </div>
      <div className="oz-mode" inert={busy}>
        <ThemeToggle
          value={dark ? "dark" : "light"}
          onValueChange={toggleTheme}
          reveal={!reduced}
        />
      </div>
      <div className="oz-task" inert={busy} aria-busy={busy || undefined}>
        {children}
      </div>
    </main>
  );
}
