import { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { createDatabase } from '../api.ts';
import { InlineView } from '../components/InlineView.tsx';
import type { ViewKind } from '../../../shared/ipc/types.ts';
import type { CardPageRenderer, InlineViewHost, MountedView, InlineViews } from '../types.ts';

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
