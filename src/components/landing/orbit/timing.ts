import { clamp } from "@/components/landing/fibre-story-core";
export const variants = ["eclipse", "gravity", "trajectory"] as const;
export type Variant = (typeof variants)[number];
export const devices = ["phone", "tablet", "computer"] as const;
export type Device = (typeof devices)[number];
export function deviceAt(width: number): Device {
  return width < 640 ? "phone" : width < 1024 ? "tablet" : "computer";
}
export function visibility(top: number, bottom: number, height: number, delay: number) {
  const smooth = (value: number) => value * value * (3 - 2 * value);
  return {
    enter: smooth(clamp((1 - top / height - delay) / 0.28)),
    exit: smooth(
      clamp(Math.max((bottom / height - 0.04) / 0.26, bottom / Math.max(1, bottom - top))),
    ),
  };
}
