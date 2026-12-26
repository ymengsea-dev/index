import { invoke, listen } from '../../shared/ipc/client.ts';
import type { ViewKind, TrashEntry, NoteFile, UnlistenFn, ViewData, ViewDefinition, ViewSource } from '../../shared/ipc/types.ts';
import type { NotePropertyChange, BoardCardMove } from './types.ts';

/**
 * Rust calls for lists and boards inside notes. Once made, a database opens and
 * changes through `viewsService.ts`, with its `database.json` path as the view id.
 */

/** Makes `<note>/Board/database.json` and returns the folder name for the ```` ```view ```` block. */
export function createDatabase(notePath: string, kind: ViewKind): Promise<string> {
  return invoke('database_create', { notePath, kind });
}

/** Rust calls for list and board views: saved views, and databases inside notes by file. */

export function listViews(): Promise<ViewDefinition[]> {
  return invoke('view_list', {});
}

export function createSavedView(name: string, kind: ViewKind, source: ViewSource): Promise<ViewDefinition> {
  return invoke('view_create', { name, kind, source });
}

export function saveView(definition: ViewDefinition): Promise<ViewDefinition> {
  return invoke('view_save', { definition });
}

/** Runs the view: source, filter, sort, group. */
export function openView(id: string): Promise<ViewData> {
  return invoke('view_open', { id });
}

/** A new note in the view's folder; on a board, `column` sets its group property. */
export function createNoteInView(id: string, column: string | null): Promise<NoteFile> {
  return invoke('view_new_note', { id, column });
}

/** Edits one front matter line and never adds a key. */
export function setNoteProperty(change: NotePropertyChange): Promise<NoteFile> {
  return invoke('note_set_property', change);
}

export function moveBoardCard(move: BoardCardMove): Promise<null> {
  return invoke('view_move_card', move);
}

/** Returns how many notes were changed. */
export function renameBoardColumn(id: string, from: string, to: string): Promise<number> {
  return invoke('view_rename_column', { id, from, to });
}

/** Deletes a board column; its cards move to "No value". Returns how many notes changed. */
export function removeBoardColumn(id: string, column: string): Promise<number> {
  return invoke('view_remove_column', { id, column });
}

/** A card or row's title is its note's name. Returns the new path. */
export function renameNote(path: string, newName: string): Promise<string> {
  return invoke('note_rename', { path, newName });
}

/** Moves a card or row's note to the Archive. */
export function archiveNote(path: string): Promise<TrashEntry> {
  return invoke('note_delete', { path });
}

/** The index caught up with a change on disk, so open views should run again. */
export function onIndexUpdated(handler: () => void): Promise<UnlistenFn> {
  return listen('index-updated', handler);
}
