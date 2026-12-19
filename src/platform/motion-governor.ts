export const MOTION_FPS_FLOOR = 24;
export const MOTION_FRAME_BUDGET_MS = 1000 / MOTION_FPS_FLOOR;

export type MotionQuality = "full" | "reduced" | "static";

export interface MotionGovernor {
  readonly quality: MotionQuality;
  /** Feed each active animation frame timestamp. */
  sample(now: number): MotionQuality;
  /** Clear the interval history after pausing, hiding or scrolling. */
  reset(): void;
}

/**
 * Keeps continuous decorative motion above the house 24fps floor. One slow
 * frame is tolerated; twelve consecutive slow intervals reduce quality, and
 * one further slow window settles the animation into a static pose.
 */
export function createMotionGovernor(options: {
  onQualityChange?: (quality: MotionQuality) => void;
  slowFrames?: number;
  budgetMs?: number;
}): MotionGovernor {
  const slowFrames = Math.max(1, options.slowFrames ?? 12);
  const budgetMs = options.budgetMs ?? MOTION_FRAME_BUDGET_MS;
  let quality: MotionQuality = "full";
  let previous: number | null = null;
  let slow = 0;

  function change(next: MotionQuality) {
    if (quality === next) return;
    quality = next;
    options.onQualityChange?.(next);
  }

  return {
    get quality() {
      return quality;
    },
    sample(now) {
      if (quality === "static") return quality;
      if (previous === null) {
        previous = now;
        return quality;
      }
      const interval = now - previous;
      previous = now;
      if (interval <= budgetMs) {
        slow = 0;
        return quality;
      }
      slow += 1;
      if (slow < slowFrames) return quality;
      slow = 0;
      change(quality === "full" ? "reduced" : "static");
      return quality;
    },
    reset() {
      previous = null;
      slow = 0;
    },
  };
}
