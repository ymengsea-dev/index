import { useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ViewKind } from '../../../shared/ipc/index.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { createDatabase } from '../services/databaseService.ts';
import { InlineView } from '../components/InlineView.tsx';
import { type CardPageRenderer } from '../components/CardPanel.tsx';
import type { InlineViewHost } from '../extensions/inlineViews.ts';

interface MountedView {
  readonly element: HTMLElement;
  /** The database folder named in the block. */
  readonly folder: string;
  /** Stays the same while the widget lives, so React keeps the view's state. */
  readonly key: number;
}

interface InlineViews {
  readonly host: InlineViewHost;
  /** Render these next to the editor. Portals keep the app's providers around each view. */
  readonly portals: ReactNode;
}

/** Fills the editor's ```` ```view ```` widgets with React views, and makes new ones for the `/` menu. */
export function useInlineViews(
  notePath: string,
  onOpenNote: (path: string) => void,
  renderCardPage: CardPageRenderer,
): InlineViews {
  const { showError } = useVault();
  const [mounted, setMounted] = useState<readonly MountedView[]>([]);
  const nextKey = useRef(0);

  const host = useMemo<InlineViewHost>(
    () => ({
      create: async (kind: ViewKind) => {
        try {
          return await createDatabase(notePath, kind);
        } catch (cause) {
          showError(cause);
          return null;
        }
      },
      mount: (element, folder) => {
        const key = nextKey.current++;
        setMounted((current) => [...current, { element, folder, key }]);
      },
      unmount: (element) => {
        setMounted((current) => current.filter((view) => view.element !== element));
      },
    }),
    [notePath, showError],
  );

  const portals = mounted.map(({ element, folder, key }) =>
    createPortal(<InlineView notePath={notePath} folder={folder} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />, element, String(key)),
  );
  return { host, portals };
}
