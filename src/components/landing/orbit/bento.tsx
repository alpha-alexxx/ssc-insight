import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { animate } from "motion";
import { PlainIcon } from "@/components/ui/icon";
import { useInteractionReducedMotion } from "@/components/ui/ui-interaction-motion";
import { moons } from "./orbit";
import type { Device } from "./timing";
import "./bento.css";

type Tool = (typeof moons)[number];

function Stroke({
  path,
  start,
  end = 1,
  children,
}: {
  path: string;
  start: number;
  end?: number;
  children?: ReactNode;
}) {
  return (
    <g className="beam" style={{ "--from": start, "--duration": end - start } as CSSProperties}>
      <path d={path} className="guide" />
      <path d={path} pathLength={1} className="trace" />
      <path d={path} pathLength={1} className="trail" />
      <path d={path} pathLength={1} className="tip" />
      {children}
    </g>
  );
}

function Planner() {
  return (
    <>
      <rect x="56" y="22" width="133" height="110" rx="13" className="tint" />
      <Stroke
        start={0}
        end={0.45}
        path="M70 22H175Q189 22 189 36V118Q189 132 175 132H70Q56 132 56 118V36Q56 22 70 22ZM56 49H189M84 16V30M161 16V30"
      />
      {Array.from({ length: 15 }, (_, index) => {
        const start = 0.14 + index * 0.031;
        return (
          <g
            key={index}
            transform={
              "translate(" + (70 + (index % 5) * 23) + " " + (60 + Math.floor(index / 5) * 22) + ")"
            }
          >
            <Stroke
              start={start}
              end={start + 0.12}
              path="M3 0H10Q13 0 13 3V10Q13 13 10 13H3Q0 13 0 10V3Q0 0 3 0Z"
            >
              {[2, 8, 10].includes(index) && <rect width="13" height="13" rx="3" className="lit" />}
            </Stroke>
          </g>
        );
      })}
      <Stroke
        start={0.56}
        end={0.79}
        path="M146 88H199Q209 88 209 78V55Q209 45 219 45H265M209 78H265M209 78V101Q209 111 219 111H265"
      />
      <circle cx="242" cy="78" r="21" fill="var(--panel)" />
      <Stroke start={0.73} end={0.9} path="M242 57a21 21 0 1 1 0 42a21 21 0 1 1 0-42" />
      <Stroke start={0.87} path="M232 78l7 7 14-15" />
    </>
  );
}
function Tracker() {
  const points = [
    [32, 116],
    [75, 94],
    [117, 104],
    [159, 55],
    [201, 77],
    [244, 39],
    [286, 23],
  ];
  return (
    <>
      <defs>
        <linearGradient id="chart-fade" x2="0" y2="1">
          <stop stopColor="currentColor" stopOpacity=".35" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="guide" strokeDasharray="2 5" d="M32 25H286M32 58H286M32 91H286M32 124H286" />
      <path
        d={"M" + points.join("L") + "V132H32Z"}
        stroke="none"
        fill="url(#chart-fade)"
        opacity="var(--ink)"
      />
      <Stroke start={0} path={"M" + points.join("L")} />
      {points.map(([left, top], index) => (
        <g
          key={left}
          style={{
            opacity:
              "clamp(0, (var(--ink) - " +
              [0, 0.14, 0.29, 0.51, 0.68, 0.86, 0.95][index] +
              ") * 20, 1)",
          }}
        >
          <path d={"M" + left + " " + top + "V132"} className="guide" strokeDasharray="2 4" />
          <circle cx={left} cy={top} r={index === 6 ? 11 : 8} className="tint" />
          <circle cx={left} cy={top} r="4" fill="var(--panel)" />
        </g>
      ))}
    </>
  );
}
function Journal() {
  return (
    <g transform="rotate(-8 160 78)">
      <rect x="105" y="16" width="112" height="122" rx="10" className="tint" />
      <Stroke
        start={0}
        end={0.52}
        path="M116 16H207Q217 16 217 26V116H116Q105 116 105 127V27Q105 16 116 16ZM105 127Q105 138 116 138H217M213 117V137M116 127H204M124 16V116"
      />
      <Stroke start={0.24} end={0.48} path="M185 16V45L193 39 201 45V16M137 37H165" />
      <Stroke
        start={0.44}
        end={0.69}
        path="M137 63q25 -29 9 -3t7 -3q4 -4 3 2t7 -2q2 9 11 0q6 -3 2 3t11 -1l15 -3"
      />
      <Stroke
        start={0.63}
        end={0.86}
        path="M137 79q11 -11 10 -3t12 -5q3 12 12 -1q7 -7 1 6t15 -2q3 4 13 -1"
      />
      <Stroke start={0.83} path="M137 96q9 -15 10 -6t12 -5q5 -3 3 3t15 -1" />
    </g>
  );
}
function Coach() {
  return (
    <>
      {[24, 55, 88, 120].map((top, index) => (
        <g key={top}>
          <Stroke
            start={index * 0.07}
            end={0.42 + index * 0.07}
            path={"M46 " + top + "C87 " + top + " 86 75 118 75"}
          />
          <circle cx="46" cy={top} r="5" className="tint" />
        </g>
      ))}
      <circle cx="142" cy="75" r="24" className="tint" />
      <Stroke
        start={0.35}
        end={0.63}
        path="M142 58Q144 73 159 75Q144 77 142 92Q140 77 125 75Q140 73 142 58Z"
      />
      <Stroke
        start={0.58}
        end={0.82}
        path="M166 75H189V53Q189 42 200 42H270Q281 42 281 53V92Q281 103 270 103H213L189 119V75"
      />
      <Stroke start={0.77} path="M207 60H262M207 73H252M207 86H235" />
    </>
  );
}
function Files() {
  return (
    <>
      <Stroke start={0} end={0.45} path="M83 132V56Q83 47 92 47H134L148 62H221Q230 62 230 71V95" />
      <g className="paper-slip">
        <path d="M169 16H201L218 33V91H160V25Q160 16 169 16Z" fill="var(--panel)" stroke="none" />
        <Stroke
          start={0.17}
          end={0.62}
          path="M160 91V25Q160 16 169 16H201L218 33V91H160M201 16V33H218M173 45H204M173 56H194"
        />
      </g>
      <path
        d="M83 132L103 85Q106 78 114 78H240Q249 78 245 88L228 126Q225 132 218 132Z"
        fill="var(--panel)"
        stroke="none"
      />
      <Stroke
        start={0.51}
        end={0.9}
        path="M83 132L103 85Q106 78 114 78H240Q249 78 245 88L228 126Q225 132 218 132Z"
      />
      <Stroke start={0.8} path="M153 105l7 7 15-15" />
    </>
  );
}
const drawings = {
  planner: Planner,
  tracker: Tracker,
  journal: Journal,
  coach: Coach,
  files: Files,
};
function Card({ tool, select }: { tool: Tool; select: (device: Device) => void }) {
  const quiet = useInteractionReducedMotion();
  const art = useRef<HTMLDivElement>(null);
  const playback = useRef<ReturnType<typeof animate> | null>(null);
  useEffect(
    () => () => {
      playback.current?.stop();
      art.current?.style.removeProperty("--replay");
    },
    [quiet],
  );
  function replay() {
    const element = art.current;
    if (quiet || !element) return;
    playback.current?.stop();
    playback.current = animate(0, 1, {
      duration: 1.65,
      ease: "linear",
      onUpdate(value) {
        element.style.setProperty("--replay", String(value));
      },
      onComplete() {
        element.style.removeProperty("--replay");
      },
    });
  }
  const Drawing = drawings[tool.id];
  const device = tool.device;
  return (
    <article
      data-tool={tool.id}
      onPointerEnter={(event) => {
        if (event.pointerType !== "touch") replay();
      }}
      onFocus={(event) => {
        if (event.target.matches(":focus-visible")) replay();
      }}
    >
      <div className="bento-art" ref={art} data-scene="0" aria-hidden="true">
        <svg
          viewBox="0 0 320 156"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinejoin="round"
          strokeLinecap="round"
        >
          <Drawing />
        </svg>
      </div>
      <h3>
        <PlainIcon name={tool.icon} size={21} />
        {tool.title}
      </h3>
      <p>{tool.description}</p>
      {device ? (
        <a
          className="round"
          aria-label={"Watch " + tool.title + " recording"}
          href="#player"
          onClick={() => select(device)}
        >
          <PlainIcon name="play" size={16} />
        </a>
      ) : (
        !quiet && (
          <button
            className="round"
            type="button"
            aria-label={"Replay " + tool.title + " illustration"}
            onClick={replay}
          >
            <PlainIcon name="rotateCcw" size={16} />
          </button>
        )
      )}
    </article>
  );
}
export function Bento({ select }: { select: (device: Device) => void }) {
  return (
    <section className="wrap features" id="features">
      <h2 className="display" data-scene="0">
        Five tools. One orbit.
      </h2>
      <div className="bento">
        {moons.map((tool) => (
          <Card key={tool.id} tool={tool} select={select} />
        ))}
      </div>
    </section>
  );
}
