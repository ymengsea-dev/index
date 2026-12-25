import { useState, type PointerEvent } from 'react';

const STORAGE_KEY = 'cardPanelWidth';
const MIN_WIDTH = 400;
/** Room left for the board beside the widest panel. */
const MIN_GAP = 120;

interface PanelWidth {
  /** The width the user dragged to, or null for the default from `--card-panel-width`. */
  readonly width: number | null;
  /** Put on the panel's left edge; dragging it sets the width. */
  readonly startResize: (event: PointerEvent<HTMLElement>) => void;
}

/** The card panel's width, dragged from its left edge and remembered on this Mac. */
export function usePanelWidth(): PanelWidth {
  const [width, setWidth] = useState<number | null>(readSaved);

  function startResize(event: PointerEvent<HTMLElement>) {
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    let latest = width;

    const onMove = (move: globalThis.PointerEvent) => {
      latest = clampWidth(window.innerWidth - move.clientX);
      setWidth(latest);
    };
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      if (latest !== null) save(latest);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
  }

  return { width, startResize };
}

function clampWidth(width: number): number {
  const max = Math.max(MIN_WIDTH, window.innerWidth - MIN_GAP);
  return Math.round(Math.min(Math.max(width, MIN_WIDTH), max));
}

// The width is a per-device convenience: storage can be off, so both calls may fail quietly.
function readSaved(): number | null {
  try {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY));
    return saved > 0 ? clampWidth(saved) : null;
  } catch {
    return null;
  }
}

function save(width: number) {
  try {
    window.localStorage.setItem(STORAGE_KEY, String(width));
  } catch {
    // Not remembered; the panel still works at this width until it closes.
  }
}
