import { invoke, type NoteFile, type TrashEntry } from '../../../shared/ipc/index.ts';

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
