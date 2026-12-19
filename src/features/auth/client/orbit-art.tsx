import { useId } from "react";

export function OrbitLogo({ symbol = false }: { symbol?: boolean }) {
  return <span className={symbol ? "oz-symbol" : "oz-logo"} role="img" aria-label="Orbit Zone" />;
}

// A fixed star field keeps the same composition across theme changes and replays.
const stars = Array.from({ length: 106 }, (_, i) => ({
  x: (i * 271.55 + i * i * 2.21) % 590,
  y: (i * 159.2 + i * i * 3.14) % 720,
  radius: 0.42 + (i % 7) * 0.14,
  opacity: 0.14 + (i % 6) * 0.08,
}));

export function OrbitArt({ recovery }: { recovery: boolean }) {
  const uid = useId();
  const ref = (id: string) => `url(#${uid}${id})`;
  return (
    <svg className="oz-space" aria-hidden="true" viewBox="0 0 640 420" fill="none">
      <defs>
        <radialGradient id={uid + "planet"} cx="30%" cy="17%" r="87%">
          <stop stopColor="var(--pearl)" />
          <stop offset=".18" stopColor="var(--light-side)" />
          <stop offset=".46" stopColor="var(--mid-side)" />
          <stop offset=".83" stopColor="var(--shade)" />
          <stop offset=".955" stopColor="var(--deep)" />
          <stop offset="1" stopColor="var(--rim)" />
        </radialGradient>
        <radialGradient id={uid + "moon"} cx="28%" cy="27%" r="78%">
          <stop stopColor="var(--pearl)" />
          <stop offset=".32" stopColor="var(--light-side)" />
          <stop offset=".79" stopColor="var(--mid-side)" />
          <stop offset="1" stopColor="var(--shade)" />
        </radialGradient>
        <linearGradient id={uid + "ice"} x1="0" x2="1">
          <stop stopColor="var(--light-side)" stopOpacity=".48" />
          <stop offset=".33" stopColor="var(--pearl)" />
          <stop offset=".64" stopColor="var(--pearl)" />
          <stop offset="1" stopColor="var(--mid-side)" stopOpacity=".7" />
        </linearGradient>
        <radialGradient id={uid + "aura"}>
          <stop stopColor="var(--light-side)" stopOpacity=".65" />
          <stop offset="1" stopColor="var(--light-side)" stopOpacity="0" />
        </radialGradient>
        <clipPath id={uid + "disc"}>
          <circle r="113" />
        </clipPath>
        <clipPath id={uid + "front"}>
          <rect x="-290" width="580" height="120" />
        </clipPath>
        <g id={uid + "rings"} stroke={ref("ice")}>
          <ellipse rx="234" ry="50" strokeWidth="1.5" opacity=".64" />
          <ellipse rx="216" ry="44" strokeWidth=".8" opacity=".62" />
          <ellipse rx="195" ry="40" strokeWidth="4" opacity=".24" />
          <ellipse rx="191" ry="38" strokeWidth="1.4" />
          <ellipse rx="175" ry="35" strokeWidth=".75" opacity=".54" />
          <ellipse rx="270" ry="61" strokeWidth=".65" opacity=".48" />
        </g>
      </defs>
      <g transform="translate(340 196)">
        <circle r="202" fill={ref("aura")} opacity=".64" />
        <g transform={recovery ? "rotate(-37)" : "rotate(-22)"}>
          <use href={"#" + uid + "rings"} />
        </g>
        <circle r="113" fill={ref("planet")} className="oz-world" />
        <g clipPath={ref("disc")} transform="rotate(-22)" stroke="var(--pearl)">
          {[-68, -38, 0, 38, 68].map((y) => (
            <ellipse
              key={y}
              cy={y}
              rx={Math.sqrt(113 ** 2 - y ** 2)}
              ry="19"
              strokeWidth=".8"
              opacity=".13"
            />
          ))}
          {[-86, -44, 0, 44, 86].map((x) => (
            <path
              key={x}
              d={`M0 -113 C ${x * 1.32} -96 ${x * 1.32} 96 0 113`}
              strokeWidth=".9"
              opacity=".15"
            />
          ))}
        </g>
        <g transform={recovery ? "rotate(-37)" : "rotate(-22)"}>
          <use href={"#" + uid + "rings"} clipPath={ref("front")} />
          <g className="oz-satellite">
            <circle r="21" fill={ref("moon")} />
            <circle r="21" stroke="var(--pearl)" strokeOpacity=".42" />
          </g>
        </g>
      </g>
      <circle cx="26" cy="412" r="88" fill={ref("planet")} opacity=".88" />
      <circle cx="116" cy="104" r="11" fill={ref("moon")} />
      <circle cx="479" cy="316" r="6" fill={ref("moon")} />
    </svg>
  );
}

export function Sky() {
  return (
    <svg className="oz-sky" viewBox="0 0 585 720" preserveAspectRatio="none" aria-hidden="true">
      <g fill="currentColor">
        {stars.map(({ x, y, radius, opacity }, i) => (
          <circle key={i} cx={x} cy={y} r={radius} opacity={opacity} />
        ))}
        {[
          [170, 325],
          [328, 618],
          [458, 126],
          [60, 465],
          [430, 335],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            d="M0 -7 Q.5 -.5 5 0 Q.5 .5 0 7 Q-.5 .5 -5 0 Q-.5 -.5 0 -7"
            opacity=".88"
          />
        ))}
      </g>
      <g fill="none" stroke="currentColor" strokeWidth=".8" opacity=".2">
        <ellipse cx="303" cy="542" rx="520" ry="159" transform="rotate(-27 303 542)" />
        <ellipse cx="303" cy="542" rx="610" ry="206" transform="rotate(-27 303 542)" />
        <ellipse cx="306" cy="542" rx="545" ry="230" transform="rotate(-41 306 542)" />
      </g>
    </svg>
  );
}
