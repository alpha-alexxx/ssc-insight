import { clamp, mix } from "./fibre-story-core";

/** Shared GPU landmarks, navigation and scroll geometry. */
export const FIBRE_CHAPTERS = [
  { id: "top", label: "Introduction", from: 3.2, to: 4.5, length: 1 },
  { id: "platform", label: "Mock results", from: 4.5, to: 11, length: 0.92 },
  { id: "solution", label: "Subject breakdown", from: 11, to: 19, length: 0.92 },
  { id: "assembly", label: "Study session", from: 19, to: 22.6, length: 0.92 },
  { id: "workspace", label: "Try the workspace", from: 22.6, to: 24, length: 1 },
  { id: "features", label: "Your complete workspace", from: 24, to: 32, length: 1 },
  { id: "use-cases", label: "A little more perspective", from: 32, to: 35, length: 1 },
  { id: "questions", label: "Questions, answered", from: 35, to: 38, length: 1 },
  { id: "closing", label: "Your next chapter", from: 38, to: 42, length: 1 },
] as const;
export type FibreChapterId = (typeof FIBRE_CHAPTERS)[number]["id"];
export function chapterTime(index: number, progress: number) {
  const chapter = FIBRE_CHAPTERS[Math.round(clamp(index, 0, FIBRE_CHAPTERS.length - 1))];
  return mix(chapter.from, chapter.to, clamp(progress));
}
export function chapterProgress(index: number, time: number) {
  const chapter = FIBRE_CHAPTERS[index];
  return clamp((time - chapter.from) / (chapter.to - chapter.from));
}
export const assemblyProgress = (time: number) => clamp((time - 19.3) / 3.3);

export function locateChapter(
  boxes: Pick<DOMRect, "top" | "bottom" | "height">[],
  inset: number,
  atEnd: boolean,
) {
  const found = boxes.findIndex((box) => box.bottom > inset + 1);
  if (atEnd || found < 0) return { index: boxes.length - 1, progress: 1 };
  const box = boxes[found];
  return { index: found, progress: clamp((inset - box.top) / Math.max(1, box.height)) };
}
