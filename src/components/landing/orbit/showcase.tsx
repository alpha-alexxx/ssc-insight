import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PlainIcon } from "@/components/ui/icon";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { deviceAt, devices, type Device } from "./timing";
import { moons } from "./orbit";

const info = {
  phone: {
    label: "Phone",
    title: "Daily planning",
    description: "Check off three assignments and watch the day’s completed count change.",
    side: "Daily habits",
    detail: "Tick off routines separately from assignments.",
  },
  tablet: {
    label: "Tablet",
    title: "Journal",
    description: "Revisit a reflection, change the day’s mood and open a writing prompt.",
    side: "Daily check-in",
    detail: "Keep one check-in for the day across your collections.",
  },
  computer: {
    label: "Computer",
    title: "Mock analysis",
    description: "Compare full mocks, individual subjects and sections on the score chart.",
    side: "Score trends",
    detail: "Use percentages to compare papers with different totals.",
  },
};
export type Media = Record<Device, { poster: string; clip: string }>;
const options = devices.map((value) => ({ value, label: info[value].label }));

function subscribeViewport(notify: () => void) {
  window.addEventListener("resize", notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    window.removeEventListener("resize", notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

export function Showcase({
  media,
  quiet,
  selection,
  choose,
}: {
  media: Media;
  quiet: boolean;
  selection: Device | null;
  choose: (device: Device) => void;
}) {
  const automatic = useSyncExternalStore(
    subscribeViewport,
    () => deviceAt(window.innerWidth),
    () => null,
  );
  const device = selection ?? automatic ?? "computer";
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [paused, setPaused] = useState<boolean | null>(null);
  const [previousQuiet, setPreviousQuiet] = useState(quiet);
  if (previousQuiet !== quiet) {
    setPreviousQuiet(quiet);
    if (!paused) setPaused(null);
  }
  const [failed, setFailed] = useState(false);
  const [visible, setVisible] = useState(false);
  const awake = useSyncExternalStore(
    subscribeViewport,
    () => !document.hidden,
    () => false,
  );
  const [blocked, setBlocked] = useState(false);
  const details = info[device];
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        setVisible(entry.isIntersecting && entry.intersectionRatio >= 0.3);
      },
      { threshold: [0, 0.3] },
    );
    observer.observe(video.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const player = video.current!;
    const clip = media[device].clip;
    if (!automatic || player.dataset.clip === clip) return;
    player.dataset.clip = clip;
    player.src = clip;
    player.load();
  }, [automatic, device, media]);
  useEffect(() => {
    const player = video.current!;
    if (!visible || !awake || (paused ?? quiet) || blocked || failed) {
      player.pause();
      return;
    }
    let active = true;
    player.play().catch(() => {
      if (active) setBlocked(true);
    });
    return () => {
      active = false;
    };
  }, [device, visible, awake, paused, quiet, blocked, failed]);
  function play(restart = false) {
    const player = video.current!;
    if (failed) {
      player.src = media[device].clip;
      player.load();
    }
    if (restart) player.currentTime = 0;
    setPaused(false);
    setBlocked(false);
    setFailed(false);
    player.play().catch((error) => {
      if (error.name !== "AbortError") setBlocked(true);
    });
  }
  return (
    <section id="showcase" className="showcase wrap" aria-label="Device showcase">
      <div data-scene="0" className="show-title">
        <h2 className="display">
          One space.
          <br />
          Every screen.
        </h2>
      </div>
      <div
        className="studio"
        data-device={device}
        data-tool={moons.find((moon) => moon.device === device)?.id}
      >
        <div className="tracks" data-scene="0" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div id="player" className="viewer" role="group" aria-label="Product recordings">
          <SegmentedControl
            size="lg"
            label="Show device"
            options={options}
            value={device}
            onValueChange={(next) => choose(next as Device)}
          />
          <div className="screen-box" data-scene="0">
            <div className="frame">
              <video
                ref={video}
                playsInline
                muted
                loop
                preload="none"
                poster={media[device].poster}
                aria-label={details.title + " sample recording"}
                aria-describedby="clip-description"
                onPlaying={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                onLoadStart={(event) => {
                  setFailed(false);
                  setBlocked(false);
                  setPlaying(!event.currentTarget.paused);
                }}
                onError={() => {
                  setFailed(true);
                  setPlaying(false);
                }}
              />
            </div>
          </div>
          <div className="transport">
            <button
              type="button"
              aria-label={
                failed ? "Retry recording" : playing ? "Pause recording" : "Play recording"
              }
              onClick={() => {
                if (playing) {
                  setPaused(true);
                  video.current?.pause();
                } else play();
              }}
            >
              <PlainIcon name={failed ? "refresh" : playing ? "pause" : "play"} size={17} />
            </button>
            <button type="button" aria-label="Replay recording" onClick={() => play(true)}>
              <PlainIcon name="rotateCcw" size={16} />
            </button>
            <small role="status">
              {failed
                ? "Recording unavailable. Showing preview."
                : blocked
                  ? "Press play to start."
                  : "Sample workspace"}
            </small>
          </div>
        </div>
        <div className="aside first" data-scene=".035">
          <PlainIcon
            name={
              device === "phone"
                ? "calendarCheck"
                : device === "tablet"
                  ? "notebookPen"
                  : "chartLine"
            }
            size={25}
          />
          <h3>{details.title}</h3>
          <p id="clip-description">{details.description}</p>
        </div>
        <div className="aside last" data-scene=".055">
          <PlainIcon
            name={
              device === "phone" ? "check" : device === "tablet" ? "smile" : "chartNoAxesCombined"
            }
            size={25}
          />
          <h3>{details.side}</h3>
          <p>{details.detail}</p>
        </div>
      </div>
    </section>
  );
}
