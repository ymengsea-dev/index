import type { PropertyValue, ViewData, ViewRow } from '../../../shared/ipc/index.ts';

/** What a list or board shows: a saved view over notes, or a database inside a note. */
export type ViewTarget =
  | { readonly kind: 'saved'; readonly id: string }
  | { readonly kind: 'database'; readonly file: string };

const DATABASE_FILE = 'database.json';

/** The id the view commands take: a saved view's id, or a database's file. */
export function viewId(target: ViewTarget): string {
  return target.kind === 'saved' ? target.id : target.file;
}

/**
 * The `database.json` of the ```` ```view ```` block naming `folder` in `notePath`. It sits
 * next to the note file: inside the note's folder for `Plan/main.md`, beside a loose `Plan.md`.
 */
export function databaseFile(notePath: string, folder: string): string {
  const parts = notePath.split('/').slice(0, -1);
  return [...parts, folder, DATABASE_FILE].join('/');
}

/** The same row in a fresh copy of the view. Rows of one database share a path, so the key decides too. */
export function isSameRow(row: ViewRow, other: ViewRow): boolean {
  return row.path === other.path && row.key === other.key;
}

/** `data` with one property of `target` changed, shown before the write comes back. */
export function withRowProperty(data: ViewData, target: ViewRow, name: string, value: PropertyValue): ViewData {
  const update = (row: ViewRow): ViewRow =>
    isSameRow(row, target) ? { ...row, properties: { ...row.properties, [name]: value } } : row;
  if (data.content.type === 'list') {
    const groups = data.content.groups.map((group) => ({ ...group, rows: group.rows.map(update) }));
    return { ...data, content: { type: 'list', groups } };
  }
  const columns = data.content.columns.map((column) => ({ ...column, cards: column.cards.map(update) }));
  return { ...data, content: { type: 'board', columns } };
}
