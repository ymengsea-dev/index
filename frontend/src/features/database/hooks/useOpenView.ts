import { useCallback, useEffect, useRef, useState } from 'react';

import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { archiveNote, createNoteInView, moveBoardCard, openView, removeBoardColumn, renameBoardColumn, renameNote, saveView, setNoteProperty } from '../api.ts';
import { columnKeys, moveCardLocally } from '../utils/board.ts';
import { viewId, withRowProperty } from '../utils/viewTarget.ts';
import { useIndexUpdates } from './useIndexUpdates.ts';
import { useViews } from '../state/ViewsProvider.tsx';
import type { PropertyValue, ViewData, ViewDefinition, ViewRow } from '../../../shared/ipc/types.ts';
import type { CardDrop, ViewTarget, OpenView, Loaded } from '../types.ts';

/** The view that is open on screen. It runs again whenever the index changes. Pass a memoized target. */
export function useOpenView(target: ViewTarget | null): OpenView {
  const { showError } = useVault();
  const { refreshViews } = useViews();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // Only the answer to the latest load is shown.
  const latestLoad = useRef(0);

  const load = useCallback(() => {
    if (target === null) return;
    const ticket = ++latestLoad.current;
    openView(viewId(target)).then((data) => {
      if (ticket === latestLoad.current) setLoaded({ target, data });
    }, showError);
  }, [target, showError]);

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

  /** Runs a note or view write, then shows the view as it is now. */
  const write = useCallback(
    (change: () => Promise<unknown>) => {
      change().then(load, reportAndReload);
    },
    [load, reportAndReload],
  );

  const save = useCallback(
    (definition: ViewDefinition) => {
      if (target === null) return;
      showLocally((current) => ({ ...current, definition }));
      saveView(definition).then(() => {
        load();
        if (target.kind === 'saved') void refreshViews();
      }, reportAndReload);
    },
    [target, showLocally, load, refreshViews, reportAndReload],
  );

  const setProperty = useCallback(
    (row: ViewRow, name: string, value: PropertyValue) => {
      showLocally((current) => withRowProperty(current, row, name, value));
      setNoteProperty({ path: row.path, key: name, value, expectedHash: row.hash }).catch(reportAndReload);
    },
    [showLocally, reportAndReload],
  );

  const setTitle = useCallback(
    (row: ViewRow, title: string) => {
      write(() => renameNote(row.path, title));
    },
    [write],
  );

  const deleteRow = useCallback(
    (row: ViewRow) => {
      write(() => archiveNote(row.path));
    },
    [write],
  );

  const moveCard = useCallback(
    (drop: CardDrop) => {
      if (data === null || target === null || data.content.type !== 'board') return;
      const card = data.content.columns.flatMap((column) => column.cards).find((c) => c.key === drop.cardKey);
      if (card === undefined) return;
      const columns = moveCardLocally(data.content.columns, drop);
      showLocally((current) => ({ ...current, content: { type: 'board', columns } }));
      const order = columnKeys(columns, drop.toColumn);
      const move = { id: viewId(target), path: card.path, expectedHash: card.hash, column: drop.toColumn, order };
      write(() => moveBoardCard(move));
    },
    [data, target, showLocally, write],
  );

  const renameColumn = useCallback(
    (from: string, to: string) => {
      if (target !== null) write(() => renameBoardColumn(viewId(target), from, to));
    },
    [target, write],
  );

  const removeColumn = useCallback(
    (column: string) => {
      if (target !== null) write(() => removeBoardColumn(viewId(target), column));
    },
    [target, write],
  );

  const newRow = useCallback(
    async (column: string | null) => {
      if (target === null) return null;
      try {
        const note = await createNoteInView(viewId(target), column);
        return note.path;
      } catch (cause) {
        showError(cause);
        return null;
      }
    },
    [target, showError],
  );

  const isDatabase = target?.kind === 'database';
  return { data, isDatabase, save, setProperty, setTitle, deleteRow, moveCard, renameColumn, removeColumn, newRow };
}
