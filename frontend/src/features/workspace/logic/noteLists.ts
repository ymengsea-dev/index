// Lists of note paths that must follow renames and archives: open tabs and favorites.

import type { TreeEntry } from '../../../shared/ipc/index.ts';

const NOTE_FILE_SUFFIX = '/main.md';

/** `Plan` for `Plan/main.md`; a loose `Plan.md` is its own root. Notes under it move with it. */
function rootOf(path: string): string {
  return path.endsWith(NOTE_FILE_SUFFIX) ? path.slice(0, -NOTE_FILE_SUFFIX.length) : path;
}

/** The open note is always one of the tabs, even when it was opened before any tab existed. */
export function withOpenNote(tabs: readonly string[], openPath: string | null): string[] {
  if (openPath === null || tabs.includes(openPath)) return [...tabs];
  return [...tabs, openPath];
}

/** Opening a note normally replaces the current tab, or switches to its tab if it has one. */
export function openInPlace(tabs: readonly string[], current: string | null, path: string): string[] {
  if (tabs.includes(path)) return [...tabs];
  if (current === null || !tabs.includes(current)) return [...tabs, path];
  return tabs.map((tab) => (tab === current ? path : tab));
}

export function openInNewTab(tabs: readonly string[], path: string): string[] {
  if (tabs.includes(path)) return [...tabs];
  return [...tabs, path];
}

export interface ClosedTab {
  readonly tabs: string[];
  /** The note to show next: the neighbour of a closed current tab, or null when none is left. */
  readonly open: string | null;
}

export function closeTab(tabs: readonly string[], path: string, current: string | null): ClosedTab {
  const index = tabs.indexOf(path);
  const remaining = tabs.filter((tab) => tab !== path);
  if (path !== current) return { tabs: remaining, open: current };
  const neighbour = remaining[Math.min(index, remaining.length - 1)] ?? null;
  return { tabs: remaining, open: neighbour };
}

/** After a rename or move: the note and every note inside its folder get their new paths. */
export function replacePath(paths: readonly string[], oldPath: string, newPath: string): string[] {
  const oldRoot = rootOf(oldPath);
  const newRoot = rootOf(newPath);
  return paths.map((path) => {
    if (path === oldPath) return newPath;
    if (path.startsWith(`${oldRoot}/`)) return newRoot + path.slice(oldRoot.length);
    return path;
  });
}

/** After an archive: the note and the notes inside its folder are gone. */
export function removePath(paths: readonly string[], removed: string): string[] {
  const root = rootOf(removed);
  return paths.filter((path) => path !== removed && !path.startsWith(`${root}/`));
}

export function togglePath(paths: readonly string[], path: string): string[] {
  if (paths.includes(path)) return paths.filter((existing) => existing !== path);
  return [...paths, path];
}

/**
 * The tree without the favorites, which show in their own section instead.
 * A favorite folder goes with its contents, which show under it there. Notes inside a
 * favorite note move up to its place; folders left empty by that are dropped,
 * but a folder that was empty already stays, so notes can go in it.
 */
export function treeWithout(entries: readonly TreeEntry[], hidden: readonly string[]): TreeEntry[] {
  const kept: TreeEntry[] = [];
  for (const entry of entries) {
    const isHidden = hidden.includes(entry.path);
    if (isHidden && entry.kind === 'folder') continue;
    const children = treeWithout(entry.children, hidden);
    if (isHidden) {
      kept.push(...children);
    } else if (entry.kind === 'folder' && entry.children.length > 0 && children.length === 0) {
      continue;
    } else {
      kept.push({ ...entry, children });
    }
  }
  return kept;
}

/** The note or folder at `path` anywhere in the tree, or null. */
export function findEntry(entries: readonly TreeEntry[], path: string): TreeEntry | null {
  for (const entry of entries) {
    if (entry.path === path) return entry;
    const inside = findEntry(entry.children, path);
    if (inside !== null) return inside;
  }
  return null;
}

/** The folders that hold `path`, outermost first: `A`, `A/B` for `A/B/Plan/main.md`. */
export function folderChain(path: string): string[] {
  const parts = rootOf(path).split('/');
  const folders: string[] = [];
  for (let end = 1; end < parts.length; end++) folders.push(parts.slice(0, end).join('/'));
  return folders;
}
