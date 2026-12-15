export { Face, Landscape } from "@/app/(workspace)/journal/_journal/new/artwork";

export function Waves() {
  return (
    <svg className="waves" viewBox="0 0 320 160" aria-hidden="true">
      {Array.from({ length: 20 }, (_, index) => (
        <ellipse
          key={index}
          cx="305"
          cy="208"
          rx={index * 10 + 40}
          ry={index * 8 + 15}
          fill="none"
          stroke="currentColor"
        />
      ))}
    </svg>
  );
}
