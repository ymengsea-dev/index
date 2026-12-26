import { useCallback, useState } from 'react';

import { useSettings } from '../../../shared/state/SettingsProvider.tsx';
import { treeHasPath } from '../../../shared/utils/names.ts';
import { closeTab, openInNewTab, openInPlace, removePath, replacePath, withOpenNote } from '../utils/noteLists.ts';
import type { TreeEntry } from '../../../shared/ipc/types.ts';
import type { ChosenNotes, NoteTabs } from '../types.ts';

/** The open note and the other note tabs. Tabs last for the session; the open note is remembered. */
export function useNoteTabs(vaultRoot: string | null, tree: readonly TreeEntry[]): NoteTabs {
  const { snapshot, rememberLastNote } = useSettings();
  const [chosen, setChosen] = useState<ChosenNotes | null>(null); //start as null, one pick show root path for vault, note path, tab

  const lastNote = snapshot?.local.lastNote ?? null;
  const current = chooseCurrent(chosen, vaultRoot, lastNote, tree);
  const openPath = current?.path ?? null;
  const tabs = withOpenNote(current?.tabs ?? [], openPath);

  const choose = useCallback(
    (path: string | null, nextTabs: readonly string[]) => {
      if (vaultRoot === null) return;
      setChosen({ vaultRoot, path, tabs: nextTabs });
      rememberLastNote(path);
    },
    [vaultRoot, rememberLastNote],
  );

  const show = useCallback(
    (path: string | null) => {
      if (path === null) {
        choose(null, tabs);
        return;
      }
      choose(path, openInPlace(tabs, openPath, path));
    },
    [choose, tabs, openPath],
  );

  const showInNewTab = useCallback((path: string) => { choose(path, openInNewTab(tabs, path)); }, [choose, tabs]);

  const close = useCallback(
    (path: string) => {
      const closed = closeTab(tabs, path, openPath);
      choose(closed.open, closed.tabs);
    },
    [choose, tabs, openPath],
  );

  const pathChanged = useCallback(
    (oldPath: string, newPath: string) => {
      const nextOpen = openPath === null ? null : (replacePath([openPath], oldPath, newPath)[0] ?? null);
      choose(nextOpen, replacePath(tabs, oldPath, newPath));
    },
    [choose, tabs, openPath],
  );

  const removed = useCallback(
    (path: string) => {
      const remaining = removePath(tabs, path);
      const stillOpen = openPath !== null && remaining.includes(openPath);
      choose(stillOpen ? openPath : (remaining.at(-1) ?? null), remaining);
    },
    [choose, tabs, openPath],
  );

  return { openPath, tabs, show, showInNewTab, close, pathChanged, removed };
}

/** The notes picked in this vault, or else last session's note if it still exists. */
function chooseCurrent(
  chosen: ChosenNotes | null,
  vaultRoot: string | null,
  lastNote: string | null,
  tree: readonly TreeEntry[],
): ChosenNotes | null {
  if (vaultRoot === null) return null;
  if (chosen !== null && chosen.vaultRoot === vaultRoot) return chosen;
  if (lastNote === null || !treeHasPath(tree, lastNote)) return null;
  return { vaultRoot, path: lastNote, tabs: [lastNote] };
}
