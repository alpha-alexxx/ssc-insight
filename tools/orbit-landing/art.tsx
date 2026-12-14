import { useId } from "react";
import { OrbitArt } from "@/components/auth/orbit-art";

export function Planet({ hero = false }: { hero?: boolean }) {
  return (
    <div className="planet" aria-hidden="true">
      {hero && <canvas />}
      <OrbitArt recovery={false} />
    </div>
  );
}

export function Sky() {
  const id = useId();
  return (
    <svg className="stars" aria-hidden="true" width="100%" height="100%">
      <defs>
        <pattern id={id} width="617" height="571" patternUnits="userSpaceOnUse">
          {Array.from({ length: 137 }, (_, index) => (
            <circle
              key={index}
              cx={(index * 211.34 + index * index * 21.95) % 617}
              cy={(index * 17.57 + index * index * 41.35) % 571}
              r={index % 19 === 0 ? 1.35 : 0.35 + (index % 5) * 0.123}
              opacity={0.13 + (index % 8) * 0.084}
            />
          ))}
          <path d="M91 195q1 6 6 6-5 0-6 6-1-6-6-6 5 0 6-6M477 453q.6 4 4 4-3.4 0-4 4-.6-4-4-4 3.4 0 4-4" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

export function Lines({ index }: { index: number }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className="wire" viewBox="0 0 420 280" fill="none">
      <defs>
        <linearGradient id={id} x2="1" y2="1">
          <stop stopColor="currentColor" stopOpacity=".1" />
          <stop offset=".55" stopColor="currentColor" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".12" />
        </linearGradient>
      </defs>
      <g stroke={`url(#${id})`} strokeWidth=".94">
        {Array.from({ length: 34 }, (_, line) => {
          if (index === 0)
            return (
              <ellipse
                key={line}
                cx="198"
                cy="127"
                rx="190"
                ry="68"
                transform={`rotate(${line * 3.6 - 100} 160 134)`}
              />
            );
          if (index === 1)
            return (
              <path
                key={line}
                d={`M-40 ${190 + line * 4} C110 ${150 - line * 7} 260 ${410 - line * 6} 455 ${line * 8 - 90}`}
              />
            );
          return (
            <ellipse
              key={line}
              cx={210 + line * 1.4}
              cy="144"
              rx={64 + line * 4.4}
              ry={56 + line * 1.7}
              transform={`rotate(${-line * 1.9} 200 180)`}
            />
          );
        })}
      </g>
    </svg>
  );
}
