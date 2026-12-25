import { useCallback, useMemo } from 'react';
import { useSettings } from '../../../shared/state/SettingsProvider.tsx';
import { treeHasPath } from '../../../shared/lib/names.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { removePath, replacePath, togglePath } from '../logic/noteLists.ts';

export interface Favorites {
  /** Favorite notes and folders that still exist, in the order they were added. */
  readonly paths: readonly string[]; // favorite currently exist in the vault
  readonly isFavorite: (path: string) => boolean; // where path is save favorite
  readonly toggle: (path: string) => void; // pin or unpin
  readonly pathChanged: (oldPath: string, newPath: string) => void; // keep favorite point at the right place after rename or mvoe
  readonly removed: (path: string) => void;
}

/** Notes and folders pinned at the top of the sidebar, kept in `settings.json` so they sync. */
export function useFavorites(): Favorites {
  const { snapshot, updateVaultSettings } = useSettings();
  const { tree } = useVault();
  const saved = useMemo(() => snapshot?.vault.favorites ?? [], [snapshot]);
  // A note changed outside the app may be gone; it stays saved in case it comes back.
  const paths = saved.filter((path) => treeHasPath(tree, path));

  const save = useCallback(
    (change: (favorites: readonly string[]) => string[]) => {
      if (snapshot === null) return;
      const favorites = change(snapshot.vault.favorites);
      // Most renames don't touch a favorite; don't rewrite settings.json for those.
      const before = snapshot.vault.favorites;
      const unchanged = favorites.length === before.length && favorites.every((path, index) => path === before[index]);
      if (unchanged) return;
      updateVaultSettings({ ...snapshot.vault, favorites });
    },
    [snapshot, updateVaultSettings],
  );

  const isFavorite = useCallback((path: string) => saved.includes(path), [saved]);
  const toggle = useCallback((path: string) => { save((favorites) => togglePath(favorites, path)); }, [save]);
  const pathChanged = useCallback(
    (oldPath: string, newPath: string) => { save((favorites) => replacePath(favorites, oldPath, newPath)); },
    [save],
  );
  const removed = useCallback((path: string) => { save((favorites) => removePath(favorites, path)); }, [save]);

  return { paths, isFavorite, toggle, pathChanged, removed };
}
