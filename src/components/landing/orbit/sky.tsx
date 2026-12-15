import { useId } from "react";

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
