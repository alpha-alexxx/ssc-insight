import { addTransitionType, startTransition, useState } from "react";
import { createRoot } from "react-dom/client";
import { Blockquote } from "../../src/components/blockquote";
import { Button } from "../../src/components/button";
import { ImageViewer } from "../../src/components/image-viewer";
import {
  PageTransition,
  ROUTE_BACK,
  ROUTE_FADE,
  ROUTE_FORWARD,
} from "../../src/components/page-transition";
import { StatusButton } from "../../src/components/status-button";

const palettes = ["graphite", "terracotta", "blue", "lime", "violet", "rose"] as const;

function dataImage(label: string, from: string, to: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/><circle cx="860" cy="210" r="120" fill="white" fill-opacity=".22"/><path d="M0 650 Q 300 480 600 650 T 1200 620 V800 H0Z" fill="white" fill-opacity=".18"/><text x="54" y="92" fill="white" font-family="system-ui" font-size="42" font-weight="700">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

const reviewImages = [
  dataImage("Mountain light", "#36506f", "#d99462"),
  dataImage("Studio shadow", "#3f6b58", "#9cbec2"),
  dataImage("Night geometry", "#322a60", "#b26491"),
];

function PaletteSample({ theme, dark }: { theme: (typeof palettes)[number]; dark: boolean }) {
  return (
    <article
      data-sample={theme}
      data-mode={dark ? "dark" : "light"}
      data-theme={theme}
      data-appearance="subtle"
      className={`min-w-0 rounded-[var(--radius-panel)] border border-border bg-background p-4 text-foreground ${dark ? "dark" : ""}`}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate font-serif text-base font-semibold capitalize">{theme}</h2>
          <p className="text-xs leading-4 text-muted-foreground">
            {dark ? "Dark" : "Light"} sample
          </p>
        </div>
        <span className="rounded-full bg-primary/10 px-2 py-1 text-xs font-medium text-primary">
          Subtle
        </span>
      </header>

      <div
        data-gradient
        className="mb-3 h-12 rounded-[var(--radius-card)] shadow-[var(--landing-lift)]"
        style={{ backgroundImage: "var(--gradient-primary)" }}
      />
      <div className="tone-surface mb-4 h-8 rounded-[var(--radius-card)] bg-primary shadow-[var(--elev-pop)]" />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button compactLabel="Open">Open study workspace</Button>
        <Button variant="outline">Review schedule</Button>
        <StatusButton status="idle" compactLabel="Save">
          Save progress
        </StatusButton>
      </div>

      <p className="mb-3 max-w-[34ch] text-sm leading-6 text-pretty">
        A focused plan keeps{" "}
        <mark className="text-highlight">every highlighted revision visible past the words</mark>{" "}
        across line breaks.
      </p>
      <Blockquote className="mb-4">Consistency is a sequence of small, visible choices.</Blockquote>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="focus-ring h-10 rounded-full bg-primary px-4 text-[13px] font-medium whitespace-nowrap text-primary-foreground"
        >
          Colored surface
        </button>
        <input
          aria-label="Neutral focus target"
          defaultValue="Focus target"
          className="h-10 min-w-0 flex-1 rounded-full bg-card px-3 text-xs text-foreground ring-1 ring-border"
        />
      </div>

      <pre
        data-code
        className="overflow-x-auto rounded-[var(--radius-card)] bg-muted p-3 font-mono text-xs leading-5"
      >
        <code>const quota = 2040; // slashed zero</code>
      </pre>
    </article>
  );
}

function ViewerSample() {
  const [index, setIndex] = useState<number | null>(null);
  return (
    <section className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-card p-4">
      <div className="mb-3">
        <h2 className="font-serif text-base font-semibold">Cloud image viewer</h2>
        <p className="text-xs leading-4 text-muted-foreground">
          Open a synthetic image, press G, zoom and pan.
        </p>
      </div>
      <ImageViewer selector="img[data-zoom]" onIndexChange={setIndex}>
        <div className="grid grid-cols-3 gap-2">
          {reviewImages.map((src, i) => (
            <button
              key={src}
              type="button"
              aria-label={`Open synthetic image ${i + 1}`}
              className="focus-ring min-w-0 overflow-hidden rounded-[var(--radius-card)] bg-muted p-0"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-zoom
                src={src}
                alt={`Synthetic study image ${i + 1}`}
                width={1200}
                height={800}
                className="aspect-[3/2] w-full object-cover"
              />
            </button>
          ))}
        </div>
      </ImageViewer>
      <p className="mt-2 text-xs text-muted-foreground">
        {index === null ? "Viewer closed" : `Viewing image ${index + 1}`}
      </p>
    </section>
  );
}

function TransitionSample() {
  const [step, setStep] = useState(1);
  const move = (direction: "forward" | "back" | "fade") => {
    startTransition(() => {
      addTransitionType(
        direction === "forward" ? ROUTE_FORWARD : direction === "back" ? ROUTE_BACK : ROUTE_FADE,
      );
      setStep((current) =>
        direction === "forward"
          ? Math.min(2, current + 1)
          : direction === "back"
            ? Math.max(0, current - 1)
            : (current + 1) % 3,
      );
    });
  };
  return (
    <section
      data-transition-demo
      className="min-w-0 overflow-clip rounded-[var(--radius-panel)] border border-border bg-card"
    >
      <header
        data-transition-header
        className="flex items-center justify-between gap-3 border-b border-border px-4 py-3"
      >
        <strong className="font-serif text-sm">Fixed route header</strong>
        <span className="text-xs text-muted-foreground">Phone only</span>
      </header>
      <div className="min-h-44 p-4">
        <PageTransition>
          <div
            data-transition-page={step}
            className="flex min-h-36 flex-col justify-between gap-4 rounded-[var(--radius-card)] bg-muted/50 p-4"
          >
            <div>
              <p className="text-xs font-medium text-primary uppercase">Route {step + 1}</p>
              <h2 className="mt-1 font-serif text-xl font-semibold">
                {step === 0 ? "Dashboard" : step === 1 ? "History" : "Attempt detail"}
              </h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Page content moves as one group while the header anchors the screen.
              </p>
            </div>
          </div>
        </PageTransition>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => move("forward")}>
            Forward
          </Button>
          <Button size="sm" variant="outline" onClick={() => move("back")}>
            Back
          </Button>
          <Button size="sm" variant="ghost" onClick={() => move("fade")}>
            Browser back
          </Button>
        </div>
      </div>
    </section>
  );
}

function Review() {
  const [appearance, setAppearance] = useState("subtle");
  return (
    <main className="mx-auto min-h-svh w-full max-w-[1500px] min-w-0 p-4 sm:p-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div className="min-w-0">
          <p className="mb-1 text-xs font-medium tracking-[0.08em] text-primary uppercase">
            Synthetic review
          </p>
          <h1 className="font-serif text-2xl font-semibold tracking-[-0.02em] sm:text-3xl">
            Product UI quality board
          </h1>
          <p className="mt-1 max-w-[68ch] text-sm leading-6 text-muted-foreground">
            Six palettes, both modes, shared controls, gradients, highlights, quotations, technical
            zeros and the cloud viewer.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Appearance">
          {["flat", "subtle", "expressive"].map((value) => (
            <Button
              key={value}
              size="sm"
              variant={appearance === value ? "primary" : "outline"}
              onClick={() => {
                setAppearance(value);
                document.documentElement.dataset.appearance = value;
              }}
            >
              {value[0]!.toUpperCase() + value.slice(1)}
            </Button>
          ))}
        </div>
      </header>

      <section className="mb-5 grid min-w-0 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {palettes.map((theme) => (
          <div key={theme} className="grid min-w-0 gap-4">
            <PaletteSample theme={theme} dark={false} />
            <PaletteSample theme={theme} dark />
          </div>
        ))}
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <ViewerSample />
        <TransitionSample />
        <section className="min-w-0 rounded-[var(--radius-panel)] border border-border bg-card p-4">
          <h2 className="mb-2 font-serif text-base font-semibold">Long-form reading</h2>
          <p className="mb-3 max-w-[58ch] text-sm leading-6 text-pretty">
            A calm, readable surface uses the same design system at phone and desktop widths.
            Decorative layers fade as one isolated group while text stays crisp and keyboard focus
            remains visible.
          </p>
          <Blockquote className="mb-4 text-base leading-7">
            The work is complete when the rules survive real content, narrow screens and long action
            labels.
          </Blockquote>
          <div className="fade-group flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] bg-primary/10 p-3">
            <Button compactLabel="Resume">Resume today’s study plan</Button>
            <Button variant="ghost" compactLabel="Later">
              Remind me later today
            </Button>
          </div>
        </section>
      </div>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Review />);
