import { invoke, listen } from '../../shared/ipc/client.ts';
import type { AdoptReport, IndexProgress, UnlistenFn, BookImport, NoteFile, TrashEntry } from '../../shared/ipc/types.ts';

/** Rust calls for adopting an existing folder as a vault (`commands/vault.rs`, V-5). */

/** The notes that would get a key if the user adopts this vault. */
export function previewAdopt(): Promise<string[]> {
  return invoke('vault_adopt_preview', {});
}

export function adoptVault(): Promise<AdoptReport> {
  return invoke('vault_adopt', {});
}

/** Rust calls for the app as a whole: quitting and background indexing. */

/** Rust asks before quitting, so the UI can save first (E-5). */
export function onQuitRequested(handler: () => void): Promise<UnlistenFn> {
  return listen('before-quit', handler);
}

export function quitApp(): Promise<null> {
  return invoke('app_quit', {});
}

export function onIndexProgress(handler: (progress: IndexProgress) => void): Promise<UnlistenFn> {
  return listen('index-progress', handler);
}

/** Rust calls behind the File menu's import and export commands (`commands/io.rs`, `commands/books.rs`). */

/** Opens a native picker; progress arrives as io events. */
export function importFolder(): Promise<null> {
  return invoke('io_import_folder', {});
}

export function importFiles(): Promise<null> {
  return invoke('io_import_files', {});
}

export function exportNoteMarkdown(path: string): Promise<null> {
  return invoke('note_export_markdown', { path });
}

export function exportNoteHtml(path: string): Promise<null> {
  return invoke('note_export_html', { path });
}

/** Opens a native picker; the result arrives as `books-imported`. */
export function importBooks(): Promise<null> {
  return invoke('book_import', {});
}

export function onBooksImported(handler: (report: BookImport) => void): Promise<UnlistenFn> {
  return listen('books-imported', handler);
}

/** Rust calls for note actions (`commands/notes.rs`). */

export function createNoteInFolder(folder: string | null): Promise<NoteFile> {
  return invoke('note_create', { folder });
}

/** Returns the note's new path. */
export function renameNoteFile(path: string, newName: string): Promise<string> {
  return invoke('note_rename', { path, newName });
}

/** Returns the note's new path. */
export function moveNoteToFolder(path: string, folder: string | null): Promise<string> {
  return invoke('note_move', { path, folder });
}

/** Archives the note: it moves to `.vault/trash` until the keep period ends. */
export function moveNoteToTrash(path: string): Promise<TrashEntry> {
  return invoke('note_delete', { path });
}

/** Opens Finder with the note selected. */
export function revealInFinder(path: string): Promise<null> {
  return invoke('note_reveal', { path });
}

/** Deletes the note for good, without keeping it in the archive. */
export function deleteNoteForever(path: string): Promise<null> {
  return invoke('note_delete_forever', { path });
}

/** Creates a folder for grouping notes; a taken name gets a number. Returns its path. */
export function createFolder(parent: string | null, name: string): Promise<string> {
  return invoke('folder_create', { parent, name });
}
