import { useId } from "react";
import { MOODS, type JournalContent } from "@/features/journal/core";

export function Face({ mood, size = 32 }: { mood: JournalContent["mood"]; size?: number }) {
  const id = useId();
  const index = MOODS.findIndex((item) => item.id === mood);
  const tint =
    [
      "--chart-4",
      "--success",
      "--chart-3",
      "--chart-5",
      "--chart-2",
      "--chart-1",
      "--chart-2",
      "--destructive",
    ][index] ?? "--chart-5";
  const closed = index === 1 || index === 4;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ color: `var(${tint})` }}
    >
      <defs>
        <radialGradient id={id} cx="34%" cy="20%" r="80%">
          <stop stopColor="color-mix(in oklab, currentColor 42%, white)" />
          <stop offset=".7" stopColor="color-mix(in oklab, currentColor 79%, white)" />
          <stop offset="1" stopColor="currentColor" />
        </radialGradient>
      </defs>
      <g transform={index === 0 ? "rotate(-12 32 32)" : undefined}>
        <circle cx="32" cy="32" r="30" fill={`url(#${id})`} />
        <path
          d="M12 18 Q18 8 29 7"
          stroke="white"
          strokeWidth="3"
          opacity=".5"
          fill="none"
          strokeLinecap="round"
        />
        <g fill="var(--warning-foreground)">
          {[22, 42].map((center) => (
            <g key={center} transform={`translate(${center} 26)`}>
              {closed ? (
                <path
                  d="M-5 0 Q0 5 5 0"
                  stroke="var(--warning-foreground)"
                  strokeWidth="2.8"
                  fill="none"
                  strokeLinecap="round"
                />
              ) : (
                <>
                  {index < 3 && <ellipse rx="8" ry="9" fill="white" />}
                  <ellipse rx="3.8" ry="5" />
                  <circle cx="1" cy="-2" r="1.4" fill="white" />
                </>
              )}
            </g>
          ))}
          {index === 0 ? (
            <>
              <path d="M15 36 Q32 39 49 36 C46 60 18 60 15 36" />
              <path d="M22 49 Q32 41 42 49 Q32 59 22 49" fill="var(--destructive)" />
            </>
          ) : (
            <path
              d={
                index === 3 || index < 0
                  ? "M24 42h16"
                  : index > 3
                    ? "M24 46Q32 36 40 46"
                    : "M22 39Q32 52 42 39"
              }
              stroke="var(--warning-foreground)"
              strokeWidth="3"
              fill="none"
              strokeLinecap="round"
            />
          )}
          {index === 7 && (
            <path d="M14 13L29 20M50 13L35 20" stroke="var(--warning-foreground)" strokeWidth="4" />
          )}
          {index === 5 && (
            <path d="M12 18L24 13M52 18L40 13" stroke="var(--warning-foreground)" strokeWidth="3" />
          )}
        </g>
      </g>
    </svg>
  );
}

export function Landscape({ index }: { index: number }) {
  return (
    <svg
      className="landscape"
      viewBox="0 0 280 120"
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
    >
      <path fill="currentColor" opacity=".13" d="M0 0H280V120H0Z" />
      <circle cx={index % 2 ? 210 : 185} cy="47" r="25" fill="var(--card)" opacity=".82" />
      {index % 3 === 0 ? (
        <>
          <path
            d="M0 85L48 65L84 70L125 45L185 83L238 51L280 67V120H0Z"
            fill="currentColor"
            opacity=".33"
          />
          <path d="M0 82Q64 44 130 83T280 65V120H0Z" fill="currentColor" opacity=".45" />
          <path d="M0 86Q53 118 164 92T280 87V120H0Z" fill="currentColor" />
          {[18, 35, 44, 232, 244, 264].map((left, index) => (
            <path
              key={left}
              transform={`translate(${left} ${95 - (index % 3) * 6}) scale(${1 + (index % 3) * 0.22})`}
              d="M0 6V-30L-6 -14H-3L-9 -4H9L4 -14H6L0 -30V6"
              stroke="currentColor"
              fill="currentColor"
            />
          ))}
        </>
      ) : index % 3 === 1 ? (
        <>
          <path
            d="M0 87L50 32L86 71L135 20L198 73L251 50L280 69V120H0Z"
            fill="currentColor"
            opacity=".43"
          />
          <path d="M105 52L135 20L169 49L143 40L133 46L126 40Z" fill="var(--card)" opacity=".85" />
          <path
            d="M0 66L75 105L148 56L185 87L238 66L280 81V120H0Z"
            fill="currentColor"
            opacity=".64"
          />
          <path d="M0 95L71 74L166 108L280 85V120H0Z" fill="currentColor" />
        </>
      ) : (
        <>
          {[0, 1, 2, 3].map((step) => (
            <path
              key={step}
              transform={`translate(0 ${step * 12})`}
              d={`M0 ${55 + step * 3}Q65 ${8 + step * 15} 134 62T280 42V130H0Z`}
              fill="currentColor"
              opacity={0.22 + step * 0.18}
            />
          ))}
          <path
            d="M130 27q8 -1 10 5q3 -7 11 -7M104 38q5 0 7 4q1 -5 7 -5"
            stroke="currentColor"
            fill="none"
            strokeWidth="2"
          />
        </>
      )}
    </svg>
  );
}

/**
 * Metal-loop binding rendered along the left edge of the active writer page.
 * Unique gradient and pattern IDs keep multiple mounted pages safe.
 */
export function JournalBinding() {
  const unique = useId();
  return (
    <svg className="binding" aria-hidden="true" width="50" height="100%">
      <defs>
        <linearGradient id={unique + "metal"} x1="0%" y1="0%" x2="5%" y2="100%">
          <stop stopColor="var(--muted-foreground)" />
          <stop offset=".22" stopColor="var(--card)" />
          <stop offset=".48" stopColor="var(--muted-foreground)" />
          <stop offset="1" stopColor="var(--foreground)" />
        </linearGradient>
        <pattern
          id={unique + "loop"}
          width="100%"
          height="32"
          patternUnits="userSpaceOnUse"
          viewBox="0 0 50 32"
          preserveAspectRatio="none"
        >
          <circle cx="36" cy="17" r="6" fill="var(--border)" />
          <circle cx="36" cy="17" r="4.6" fill="var(--muted-foreground)" />
          <path
            d="M14 6C0 7 0 23 17 23L35 19"
            stroke="var(--foreground)"
            strokeWidth="5"
            opacity=".16"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M14 5C0 6 0 21 17 21L35 17"
            stroke={"url(#" + unique + "metal)"}
            strokeWidth="4.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M5 14Q8 21 17 19L34 15.8"
            stroke="var(--card)"
            opacity=".84"
            strokeWidth="1.1"
            fill="none"
          />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={"url(#" + unique + "loop)"} />
    </svg>
  );
}
