/** Pure story timing shared by the renderer, DOM controller and tests. */
export type Keyframe = readonly [time: number, value: number];
export type Track = (time: number) => number;
export const STORY_LENGTH = 18;
export const SCROLL_UNIT = 0.22;
export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Fritsch–Carlson limited Hermite interpolation, with stationary endpoints. */
export function track(keys: readonly Keyframe[]): Track {
  if (keys.length < 2 || keys.some(([x], i) => i > 0 && x <= keys[i - 1][0]))
    throw new Error("Tracks need two or more strictly ordered keyframes");
  const slopes = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]));
  const m = keys.map((_, i) => {
    if (!i || i === keys.length - 1 || slopes[i - 1] * slopes[i] <= 0) return 0;
    const a = keys[i][0] - keys[i - 1][0],
      b = keys[i + 1][0] - keys[i][0];
    return (3 * (a + b)) / ((2 * b + a) / slopes[i - 1] + (b + 2 * a) / slopes[i]);
  });
  slopes.forEach((d, i) => {
    if (!d) {
      m[i] = 0;
      m[i + 1] = 0;
      return;
    }
    const r = Math.hypot(m[i] / d, m[i + 1] / d);
    if (r > 3) {
      m[i] *= 3 / r;
      m[i + 1] *= 3 / r;
    }
  });
  return (time) => {
    if (time <= keys[0][0]) return keys[0][1];
    if (time >= keys[keys.length - 1][0]) return keys[keys.length - 1][1];
    const i = keys.findIndex(([x]) => x > time) - 1;
    const [x, y] = keys[i],
      [end, next] = keys[i + 1];
    const h = end - x,
      t = (time - x) / h;
    return (
      (2 * t * t * t - 3 * t * t + 1) * y +
      (t * t * t - 2 * t * t + t) * h * m[i] +
      (-2 * t * t * t + 3 * t * t) * next +
      (t * t * t - t * t) * h * m[i + 1]
    );
  };
}
const mapping: readonly Keyframe[] = [
  [0, 3.2],
  [2.5, 5.7],
  [3, 7],
  [10.5, 14.5],
  [11.1, 15.7],
  [18, 22.6],
];
export function storyTime(scroll: number): number {
  const s = clamp(scroll, 0, 18),
    i = Math.max(0, mapping.findIndex(([x]) => x >= s) - 1);
  return mix(
    mapping[i][1],
    mapping[i + 1][1],
    clamp((s - mapping[i][0]) / (mapping[i + 1][0] - mapping[i][0])),
  );
}
export function scrollForTime(time: number): number {
  const t = clamp(time, 3.2, 22.6),
    i = Math.max(0, mapping.findIndex(([, y]) => y >= t) - 1);
  return mix(
    mapping[i][0],
    mapping[i + 1][0],
    clamp((t - mapping[i][1]) / (mapping[i + 1][1] - mapping[i][1])),
  );
}
export const followScroll = (current: number, target: number, dt: number) =>
  target + (current - target) * Math.exp(-Math.max(0, dt) / 150);
export function seededRandom(seed = 2409): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}
export const STORY = {
  growth: track([
    [0.2, 0],
    [0.4, 0.26],
    [0.6, 0.43],
    [1, 0.72],
    [1.5, 0.9],
    [2.1, 1],
  ]),
  density: track([
    [0.3, 0.3],
    [2, 1],
  ]),
  settle: track([
    [1.9, 0],
    [3, 1],
  ]),
  dolly: track([
    [3.2, 0],
    [3.6, 0.5],
    [4, 2.4],
    [4.4, 3.2],
    [5.4, 3.5],
  ]),
  wall: track([
    [3.2, 0.47],
    [3.6, 0.48],
    [4.6, 0.53],
    [7, 0.55],
  ]),
  heroAlpha: track([
    [3.2, 1],
    [8.4, 0.75],
    [9.2, 0.75],
    [11.6, 0],
  ]),
  heroThin: track([
    [7, 0],
    [8.4, 1],
  ]),
  wave: track([
    [3.2, 0.012],
    [4.6, 0.23],
    [7, 0.23],
    [8.4, 0.05],
  ]),
  heroExit: track([
    [3.6, 0],
    [3.95, 1],
  ]),
  line: track([
    [4.15, 0],
    [4.6, 1],
  ]),
  brush: track([
    [4.6, 0],
    [4.7, 0.2],
    [4.85, 0.38],
    [5, 0.52],
    [5.2, 0.68],
    [5.5, 0.86],
    [5.9, 1],
  ]),
  brushSharp: track([
    [7, 0],
    [8.2, 1],
  ]),
  brushDroop: track([
    [4.6, 2.2],
    [7, 2],
    [7.6, 0.9],
    [8.2, 0.2],
    [9.2, 0.1],
  ]),
  brushSpread: track([
    [4.6, 1],
    [7, 1.1],
    [8.2, 1.8],
    [9.2, 2.2],
  ]),
  brushX: track([
    [4.6, 0.605],
    [7, 0.6],
    [9.2, 1.08],
  ]),
  brushY: track([
    [4.6, 0.5],
    [7, 0.5],
    [9.2, 0.18],
  ]),
  brushExit: track([
    [9.8, 1],
    [11.5, 0],
  ]),
  secondWall: track([
    [8.5, 0.38],
    [9.05, 0.38],
    [9.1, 0.49],
    [9.25, 0.52],
    [9.8, 0.58],
    [10.5, 0.62],
    [11.5, 0.7],
  ]),
  secondCut: track([
    [8.5, 0],
    [9.05, 1],
  ]),
  secondGlow: track([
    [8.55, 0],
    [9, 1],
    [10.4, 1],
    [11.2, 0],
  ]),
  beam: track([
    [9, 0],
    [9.3, 0.2],
    [9.6, 0.45],
    [10, 0.8],
    [10.4, 1],
  ]),
  beamX: track([
    [9, 0.52],
    [9.8, 0.58],
    [10.5, 0.62],
    [11.5, 0.66],
    [12, 0.5],
  ]),
  radius: track([
    [9, 0.04],
    [10.4, 0.4],
    [12, 0.09],
    [13.4, 0.62],
    [14, 1],
    [14.5, 1.35],
    [15.7, 1.35],
    [16.4, 0.03],
  ]),
  roll: track([
    [9, 0],
    [12, -0.35],
    [12.4, -0.52],
    [12.8, -0.7],
    [13.1, -1.15],
    [13.4, -1.8],
    [13.7, -2.62],
    [14, -3.1],
    [14.5, -Math.PI],
  ]),
  hourglass: track([
    [13.4, 0],
    [14.5, 1],
  ]),
  twist: track([
    [13.4, 0.6],
    [15.7, 2.75],
  ]),
  tube: track([
    [16, 0],
    [16.6, 1],
  ]),
  tubeScale: track([
    [16, 0.7],
    [16.4, 0.82],
    [16.8, 0.98],
    [17.2, 1.08],
    [17.6, 1.22],
    [18, 1.5],
    [18.4, 1.9],
  ]),
  tubeZ: track([
    [16, 0],
    [16.5, 0.6],
    [17, 0.9],
    [17.4, 1.4],
    [18, 3],
    [18.4, 4.4],
  ]),
  tubeAlpha: track([
    [9, 1],
    [18.2, 1],
    [18.6, 0],
  ]),
  irisIn: track([
    [18.55, 0],
    [18.85, 1],
  ]),
  irisInner: track([
    [18.6, 0.03],
    [18.8, 0.04],
    [19.2, 0.09],
    [19.6, 0.16],
    [20.2, 0.32],
  ]),
  irisOuter: track([
    [18.6, 0.05],
    [18.8, 0.09],
    [19.2, 0.19],
    [19.6, 0.45],
    [20.2, 0.95],
  ]),
  dashboard: track([
    [19.3, 0],
    [20.2, 0.45],
    [21.4, 0.85],
    [22.6, 1],
  ]),
};
/** Original loop: low left entrance, tall crest, descending curl, right exit. */
export const TUBE_POINTS = [
  [-2.8, -1.1, -0.2],
  [-2, -0.9, 0],
  [-1.3, -0.1, 0.1],
  [-1, 1, 0.15],
  [-0.45, 1.65, 0],
  [0.35, 1.72, -0.1],
  [1, 1.15, -0.2],
  [1.05, 0.35, 0],
  [0.65, -0.25, 0.2],
  [-0.05, -0.5, 0.3],
  [-0.55, -0.25, 0.4],
  [-0.45, 0.3, 0.3],
  [0.2, 0.45, 0.1],
  [1, 0.05, 0],
  [1.8, -0.55, -0.1],
  [3, -0.25, -0.2],
] as const;
