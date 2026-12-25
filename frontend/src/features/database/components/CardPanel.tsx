import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ViewRow } from '../../../shared/ipc/index.ts';
import { Icon, styles } from '../../../shared/components/ui/index.ts';
import type { OpenView } from '../hooks/useOpenView.ts';
import { usePanelWidth } from '../hooks/usePanelWidth.ts';

/** Matches `--animate-panel-out` in app.css, so the panel unmounts once it has slid away. */
const CLOSE_MS = 180;

/** What a card's page needs: its note, a way to rename it, and the board's columns. */
export interface CardPageProps {
  readonly path: string;
  readonly onRename: (newName: string) => void;
  /** The front matter key that places the row in a column or group, such as `status`; null hides Status. */
  readonly statusKey: string | null;
  /** Every column or group; the value `''` is "No value". */
  readonly statusOptions: readonly StatusOption[];
}

export interface StatusOption {
  readonly value: string;
  readonly label: string;
}

/**
 * Draws a card's note as a full page. The editor feature provides it, so views never
 * import the editor (which itself imports views).
 */
export type CardPageRenderer = (props: CardPageProps) => ReactNode;

interface CardPanelProps {
  readonly view: OpenView;
  readonly card: ViewRow;
  readonly statusKey: string | null;
  readonly statusOptions: readonly StatusOption[];
  readonly renderPage: CardPageRenderer;
  readonly onClose: () => void;
}

/** A board card or list row opened as a note in a panel that slides in from the right. */
export function CardPanel({ view, card, statusKey, statusOptions, renderPage, onClose }: CardPanelProps) {
  const [closing, setClosing] = useState(false);
  const { width, startResize } = usePanelWidth();
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => { window.clearTimeout(timer.current); }, []);

  // A timer rather than `animationend`, so reduced motion (no animation) still closes.
  function close() {
    if (closing) return;
    setClosing(true);
    timer.current = window.setTimeout(onClose, CLOSE_MS);
  }

  // Rendered on the body, so the note editor around the board never sees its keys.
  return createPortal(
    <div
      className="fixed inset-0 z-5 flex justify-end"
      onKeyDown={(event) => {
        // The editor uses Escape first, such as to close its `/` menu.
        if (event.key === 'Escape' && !event.defaultPrevented) close();
      }}
    >
      <div
        className={`absolute inset-0 bg-[color-mix(in_srgb,var(--ink)_14%,transparent)] ${closing ? 'animate-veil-out' : 'animate-veil-in'}`}
        aria-hidden="true"
        onMouseDown={close}
      />
      <aside
        className={`relative flex flex-col w-(--card-panel-width) max-w-full h-full bg-paper text-ink shadow-(--shadow-popover) ${closing ? 'animate-panel-out' : 'animate-panel-in'}`}
        // A dragged width wins over the default from the token.
        style={width === null ? undefined : { width }}
        role="dialog"
        aria-label={card.title}
      >
        <div
          className="group absolute inset-y-0 -left-1 z-2 flex justify-center w-2 cursor-col-resize touch-none"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize panel"
          onPointerDown={startResize}
        >
          <span className="w-0.5 h-full bg-transparent group-hover:bg-accent group-active:bg-accent" />
        </div>
        <div className="flex flex-none items-center h-(--toolbar-height) px-3">
          <button type="button" className={styles.iconButton} aria-label="Close panel" title="Close panel (Esc)" onClick={close}>
            <Icon name="collapseRight" />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto">
          {renderPage({
            path: card.path,
            onRename: (newName) => { view.setTitle(card, newName); },
            statusKey,
            statusOptions,
          })}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
