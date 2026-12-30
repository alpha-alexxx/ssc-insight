/** Pure story timing shared by the renderer, DOM controller and tests. */
export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v));
