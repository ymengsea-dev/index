import { useCallback, useEffect, useRef, useState } from 'react';
import type { PropertyValue, ViewData, ViewDefinition, ViewRow } from '../../shared/ipc/index.ts';
import { useVault } from '../../shared/vault/index.ts';
import {
  addDatabaseRow,
  deleteDatabaseRow,
  moveDatabaseCard,
  openDatabase,
  renameDatabaseColumn,
  saveDatabaseSettings,
  setDatabaseCell,
  setDatabaseTitle,
} from '../api/databaseApi.ts';
import { createNoteInView, moveBoardCard, openView, renameBoardColumn, saveView, setNoteProperty } from '../api/viewsApi.ts';
import { columnKeys, moveCardLocally, type CardDrop } from '../logic/board.ts';
import { withRowProperty, type ViewTarget } from '../logic/viewTarget.ts';
import { useIndexUpdates } from './useIndexUpdates.ts';
import { useViews } from './ViewsProvider.tsx';

export interface OpenView {
  /** The view's rows and settings, or null while loading. */
  readonly data: ViewData | null;
  /** True for a saved view, whose rows are notes; false for a database, whose rows are data only. */
  readonly rowsAreNotes: boolean;
  /** Saves new settings (columns, filters, sort, grouping, pin) and runs the view again. */
  readonly save: (definition: ViewDefinition) => void;
  /** Writes one property of one row: one front matter line, or one cell (L-5). */
  readonly setProperty: (row: ViewRow, name: string, value: PropertyValue) => void;
  /** Renames a database row. Note titles come from their files, so saved views ignore it. */
  readonly setTitle: (row: ViewRow, title: string) => void;
  /** Deletes a database row. Saved views ignore it: notes are archived from the note. */
  readonly deleteRow: (row: ViewRow) => void;
  /** Moves a card on the board and saves the new card order (B-4, B-5). */
  readonly moveCard: (drop: CardDrop) => void;
  readonly renameColumn: (from: string, to: string) => void;
  /** Adds a row (L-6, B-6). Returns the new note's path, or null for a database row. */
  readonly newRow: (column: string | null) => Promise<string | null>;
}

interface Loaded {
  readonly target: ViewTarget;
  readonly data: ViewData;
}

/** The view that is open on screen. It runs again whenever the index changes. Pass a memoized target. */
export function useOpenView(target: ViewTarget | null): OpenView {
  const { showError } = useVault();
  const { refreshViews } = useViews();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Only the answer to the latest load or write is shown.
  const latestLoad = useRef(0);

  /** Shows `data` when no newer load started since `ticket`. */
  const show = useCallback(
    (ticket: number, data: ViewData) => {
      if (target !== null && ticket === latestLoad.current) setLoaded({ target, data });
    },
    [target],
  );

  const load = useCallback(() => {
    if (target === null) return;
    const ticket = ++latestLoad.current;
    const request = target.kind === 'saved' ? openView(target.id) : openDatabase(target.file);
    request.then((data) => { show(ticket, data); }, showError);
  }, [target, show, showError]);

  useEffect(load, [load]);
  useIndexUpdates(load);

  const data = loaded !== null && loaded.target === target ? loaded.data : null;

  /** Shows a change at once, before the files and index catch up. */
  const showLocally = useCallback((change: (current: ViewData) => ViewData) => {
    setLoaded((current) => (current === null ? null : { ...current, data: change(current.data) }));
  }, []);

  const reportAndReload = useCallback(
    (cause: unknown) => {
      showError(cause);
      load();
    },
    [showError, load],
  );

  /** Shows what a database write returned: the view as it is now on disk. */
  const writeDatabase = useCallback(
    (write: () => Promise<ViewData>) => {
      const ticket = ++latestLoad.current;
      write().then((next) => { show(ticket, next); }, reportAndReload);
    },
    [show, reportAndReload],
  );

  const save = useCallback(
    (definition: ViewDefinition) => {
      if (target === null) return;
      showLocally((current) => ({ ...current, definition }));
      if (target.kind === 'database') {
        writeDatabase(() => saveDatabaseSettings(target.file, definition));
        return;
      }
      saveView(definition).then(() => {
        load();
        void refreshViews();
      }, reportAndReload);
    },
    [target, showLocally, writeDatabase, load, refreshViews, reportAndReload],
  );

  const setProperty = useCallback(
    (row: ViewRow, name: string, value: PropertyValue) => {
      if (target === null) return;
      showLocally((current) => withRowProperty(current, row, name, value));
      if (target.kind === 'database') {
        const change = { file: target.file, rowKey: row.key, expectedHash: row.hash, name, value };
        writeDatabase(() => setDatabaseCell(change));
        return;
      }
      const change = { path: row.path, key: name, value, expectedHash: row.hash };
      setNoteProperty(change).catch(reportAndReload);
    },
    [target, showLocally, writeDatabase, reportAndReload],
  );

  const setTitle = useCallback(
    (row: ViewRow, title: string) => {
      if (target?.kind !== 'database') return;
      writeDatabase(() => setDatabaseTitle(target.file, row.key, row.hash, title));
    },
    [target, writeDatabase],
  );

  const deleteRow = useCallback(
    (row: ViewRow) => {
      if (target?.kind !== 'database') return;
      writeDatabase(() => deleteDatabaseRow(target.file, row.key));
    },
    [target, writeDatabase],
  );

  const moveCard = useCallback(
    (drop: CardDrop) => {
      if (data === null || target === null || data.content.type !== 'board') return;
      const card = data.content.columns.flatMap((column) => column.cards).find((c) => c.key === drop.cardKey);
      if (card === undefined) return;
      const columns = moveCardLocally(data.content.columns, drop);
      showLocally((current) => ({ ...current, content: { type: 'board', columns } }));
      const order = columnKeys(columns, drop.toColumn);
      if (target.kind === 'database') {
        writeDatabase(() => moveDatabaseCard(target.file, card.key, drop.toColumn, order));
        return;
      }
      const move = { id: target.id, path: card.path, expectedHash: card.hash, column: drop.toColumn, order };
      moveBoardCard(move).then(load, reportAndReload);
    },
    [data, target, showLocally, writeDatabase, load, reportAndReload],
  );

  const renameColumn = useCallback(
    (from: string, to: string) => {
      if (target === null) return;
      if (target.kind === 'database') {
        writeDatabase(() => renameDatabaseColumn(target.file, from, to));
        return;
      }
      renameBoardColumn(target.id, from, to).then(load, reportAndReload);
    },
    [target, writeDatabase, load, reportAndReload],
  );

  const newRow = useCallback(
    async (column: string | null) => {
      if (target === null) return null;
      if (target.kind === 'database') {
        writeDatabase(() => addDatabaseRow(target.file, column));
        return null;
      }
      try {
        const note = await createNoteInView(target.id, column);
        return note.path;
      } catch (cause) {
        showError(cause);
        return null;
      }
    },
    [target, writeDatabase, showError],
  );

  const rowsAreNotes = target?.kind !== 'database';
  return { data, rowsAreNotes, save, setProperty, setTitle, deleteRow, moveCard, renameColumn, newRow };
}
