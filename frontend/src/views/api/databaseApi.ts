import {
  invoke,
  type ContentHash,
  type PropertyValue,
  type ViewData,
  type ViewDefinition,
  type ViewKind,
} from '../../shared/ipc/index.ts';

/**
 * Rust calls for lists and boards inside notes, whose rows live in one `database.json`.
 * Every change returns the view run again.
 */

/** Makes `<note>/Board/database.json` and returns the folder name for the ```` ```view ```` block. */
export function createDatabase(notePath: string, kind: ViewKind): Promise<string> {
  return invoke('database_create', { notePath, kind });
}

export function openDatabase(file: string): Promise<ViewData> {
  return invoke('database_open', { file });
}

/** On a board, `column` sets the new row's group property. */
export function addDatabaseRow(file: string, column: string | null): Promise<ViewData> {
  return invoke('database_add_row', { file, column });
}

export interface DatabaseCellChange {
  file: string;
  rowKey: string;
  /** The row's hash as shown, so a row changed elsewhere is never overwritten. */
  expectedHash: ContentHash;
  name: string;
  value: PropertyValue;
}

export function setDatabaseCell(change: DatabaseCellChange): Promise<ViewData> {
  return invoke('database_set_cell', change);
}

export function setDatabaseTitle(file: string, rowKey: string, expectedHash: ContentHash, title: string): Promise<ViewData> {
  return invoke('database_set_title', { file, rowKey, expectedHash, title });
}

export function deleteDatabaseRow(file: string, rowKey: string): Promise<ViewData> {
  return invoke('database_delete_row', { file, rowKey });
}

/** `order` is the card keys of the target column, in their new order. */
export function moveDatabaseCard(file: string, rowKey: string, column: string, order: string[]): Promise<ViewData> {
  return invoke('database_move_card', { file, rowKey, column, order });
}

export function renameDatabaseColumn(file: string, from: string, to: string): Promise<ViewData> {
  return invoke('database_rename_column', { file, from, to });
}

export function saveDatabaseSettings(file: string, definition: ViewDefinition): Promise<ViewData> {
  return invoke('database_save_settings', { file, definition });
}
