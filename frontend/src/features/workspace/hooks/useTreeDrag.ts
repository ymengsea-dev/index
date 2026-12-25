import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { noteLocation, noteRoot } from '../../../shared/lib/names.ts';
import { canDropInto } from '../logic/treeDrop.ts';

/** The pointer must move this far before a press becomes a drag, so clicks still open notes. */
const DRAG_DISTANCE = 4;
/** Elements that take a drop carry this attribute: a folder path, or "" for the vault root. */
export const DROP_ATTRIBUTE = 'data-drop-folder';

export interface TreeDragState {
  readonly path: string;
  readonly x: number;
  readonly y: number;
  /** The folder under the pointer that would take the drop: a path, null for the root, undefined for none. */
  readonly over: string | null | undefined;
}

export interface TreeDrag {
  readonly dragging: TreeDragState | null;
  /** Put on a row's `onPointerDown` to make it draggable. */
  readonly startDrag: (event: ReactPointerEvent, path: string) => void;
}

/**
 * Drags notes and folders in the sidebar onto other folders. Pointer events, not HTML
 * drag and drop, which Tauri takes over for files dropped on the window.
 */
export function useTreeDrag(onDrop: (path: string, folder: string | null) => void): TreeDrag {
  const [dragging, setDragging] = useState<TreeDragState | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  useEffect(() => () => stopRef.current?.(), []);

  const startDrag = useCallback(
    (event: ReactPointerEvent, path: string) => {
      if (event.button !== 0) return;
      const startX = event.clientX;
      const startY = event.clientY;
      let current: TreeDragState | null = null;

      const onMove = (move: PointerEvent) => {
        const far = Math.hypot(move.clientX - startX, move.clientY - startY) >= DRAG_DISTANCE;
        if (current === null && !far) return;
        current = { path, x: move.clientX, y: move.clientY, over: dropTarget(path, move.clientX, move.clientY) };
        setDragging(current);
      };
      const onUp = () => {
        stop();
        if (current === null) return;
        // The click that follows the release would open the dragged note.
        window.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => { window.removeEventListener('click', swallow, true); }, 0);
        if (current.over !== undefined) onDrop(path, current.over);
      };
      const onKey = (key: KeyboardEvent) => {
        if (key.key === 'Escape') stop();
      };
      const stop = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('keydown', onKey);
        stopRef.current = null;
        setDragging(null);
      };

      stopRef.current?.();
      stopRef.current = stop;
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('keydown', onKey);
    },
    [onDrop],
  );

  return { dragging, startDrag };
}

/** The folder under the pointer that may take `path`, or undefined when there is none. */
function dropTarget(path: string, x: number, y: number): string | null | undefined {
  const target = document.elementFromPoint(x, y)?.closest(`[${DROP_ATTRIBUTE}]`);
  if (target === null || target === undefined) return undefined;
  const value = target.getAttribute(DROP_ATTRIBUTE);
  const folder = value === '' || value === null ? null : value;
  const item = { root: noteRoot(path), location: noteLocation(path) };
  return canDropInto(item, folder) ? folder : undefined;
}

function swallow(event: MouseEvent) {
  event.stopPropagation();
  event.preventDefault();
}
