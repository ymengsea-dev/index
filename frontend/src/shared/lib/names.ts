import type { TreeEntry } from '../ipc/index.ts';

/** Every note is a folder holding this file, like `Plan/main.md`. */
const NOTE_FILE = 'main.md';

/** The note's folder for `Plan/main.md`, or the path itself for a loose `Plan.md` or a folder. */
export function noteRoot(path: string): string {
  const suffix = `/${NOTE_FILE}`;
  return path.endsWith(suffix) ? path.slice(0, -suffix.length) : path;
}

/** The title shown for a note: its folder's name (`Plan/main.md`), or a loose file's name without `.md`. */
export function noteTitle(path: string): string {
  const name = noteRoot(path).split('/').at(-1) ?? path;
  return name.replace(/\.md$/i, '');
}

/** The folder a note sits in: `Projects` for `Projects/Plan/main.md`, null at the vault root. */
export function noteLocation(path: string): string | null {
  return parentFolder(noteRoot(path));
}

/** The folder that holds `path`, or null at the vault root. */
export function parentFolder(path: string): string | null {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? null : path.slice(0, slash);
}

/** Every folder in the tree, in tree order, for pickers such as "Move to". */
export function folderPaths(entries: readonly TreeEntry[]): string[] {
  const folders: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'folder') {
      folders.push(entry.path);
      folders.push(...folderPaths(entry.children));
    }
  }
  return folders;
}

/** True when a note or folder at `path` is somewhere in the tree. */
export function treeHasPath(entries: readonly TreeEntry[], path: string): boolean {
  return entries.some((entry) => entry.path === path || treeHasPath(entry.children, path));
}

/** Every note in the tree, in tree order. */
export function notePaths(entries: readonly TreeEntry[]): string[] {
  const notes: string[] = [];
  for (const entry of entries) {
    if (entry.kind === 'note') notes.push(entry.path);
    // A note folder can hold other notes too.
    notes.push(...notePaths(entry.children));
  }
  return notes;
}
