export const moons = [
  {
    id: "planner",
    title: "Planner",
    icon: "calendar",
    description: "Organize tasks, habits and schedules.",
    device: "phone",
  },
  {
    id: "tracker",
    title: "Mock tracker",
    icon: "chartLine",
    description: "Understand performance and score trends.",
    device: "computer",
  },
  {
    id: "journal",
    title: "Journal",
    icon: "bookOpen",
    description: "Reflect on your day in private.",
    device: "tablet",
  },
  {
    id: "coach",
    title: "AI coach",
    icon: "sparkles",
    description: "Get personalized study guidance.",
    device: null,
  },
  {
    id: "files",
    title: "Cloud files",
    icon: "folder",
    description: "Organize notes and study materials.",
    device: null,
  },
] as const;

export function orbitBounds(width: number, height: number) {
  const span = Math.min(width * 0.395, 650);
  const rise = Math.min(span * 0.265, height * 0.112);
  const depth = Math.min(57, Math.max(45, span * 0.194));
  const start = Math.min(70, Math.max(44, height * 0.068));
  const radius = Math.max(width * 0.74, 346);
  const crest = start + 2 * depth + Math.max(27, Math.min(36, width * 0.031));
  const lowest = start + (2 * rise <= depth ? 2 * depth : rise + depth + depth ** 2 / (4 * rise));
  return { span, rise, depth, start, radius, crest, lowest };
}

export function moonPoint(bounds: ReturnType<typeof orbitBounds>, phase: number) {
  const angle = phase - 0.73 * Math.sin(phase);
  const horizontal = Math.sin(angle);
  return {
    left: bounds.span * horizontal,
    top: bounds.start + bounds.rise * horizontal ** 2 + bounds.depth * (1 - Math.cos(angle)),
  };
}
