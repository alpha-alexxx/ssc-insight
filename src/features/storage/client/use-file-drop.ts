"use client";

import * as React from "react";

/**
 * Drag-and-drop upload for a whole surface.
 *
 * The file manager had this inline; the overview needs the same behaviour, and
 * two copies of enter/leave counting is how a drop target starts flickering
 * (every child element fires its own enter/leave). One depth counter, one
 * answer, used by both.
 *
 * Only a real file drag is claimed: dragging text or a link across the page
 * must keep working, so anything without `Files` in its types is ignored.
 */
export type FileDropHandlers = {
  onDragEnter: (event: React.DragEvent) => void;
  onDragOver: (event: React.DragEvent) => void;
  onDragLeave: () => void;
  onDropCapture: () => void;
  onDrop: (event: React.DragEvent) => void;
};

export function useFileDrop(
  onFiles: (files: File[]) => void,
  { enabled = true }: { enabled?: boolean } = {},
): { dragging: boolean; dropHandlers: FileDropHandlers } {
  const depth = React.useRef(0);
  const [dragging, setDragging] = React.useState(false);

  const isFileDrag = (event: React.DragEvent) => event.dataTransfer.types.includes("Files");

  const onDragEnter = React.useCallback(
    (event: React.DragEvent) => {
      if (!enabled || !isFileDrag(event)) return;
      event.preventDefault();
      depth.current += 1;
      setDragging(true);
    },
    [enabled],
  );

  const onDragOver = React.useCallback(
    (event: React.DragEvent) => {
      if (!enabled || !isFileDrag(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "copy";
    },
    [enabled],
  );

  const onDragLeave = React.useCallback(() => {
    if (!enabled) return;
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  }, [enabled]);

  // A nested dropzone can consume the drop before it bubbles.
  const onDropCapture = React.useCallback(() => {
    depth.current = 0;
    setDragging(false);
  }, []);

  const onDrop = React.useCallback(
    (event: React.DragEvent) => {
      if (!enabled || !isFileDrag(event)) return;
      event.preventDefault();
      const dropped = Array.from(event.dataTransfer.files);
      if (dropped.length) onFiles(dropped);
    },
    [enabled, onFiles],
  );

  return {
    dragging,
    dropHandlers: { onDragEnter, onDragOver, onDragLeave, onDropCapture, onDrop },
  };
}
