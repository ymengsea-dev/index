import { useState, type SyntheticEvent } from 'react';
import type { BoardColumn, ViewData, ViewDefinition, ViewRow } from '../../../../shared/ipc/index.ts';
import { Icon, Menu, type MenuItem } from '../../../../shared/components/ui/index.ts';
import { columnKeys, columnTitle, moveItem, NO_VALUE, savedColumnNames } from '../../logic/board.ts';
import * as styles from '../styles.ts';
import { useCardDrag } from '../../hooks/useCardDrag.ts';
import { useClampedScroll } from '../../hooks/useClampedScroll.ts';
import { BoardCard, CardTitleEditor, DropLine } from './BoardCard.tsx';
import { CardPanel, type CardPageRenderer } from '../CardPanel.tsx';
import type { OpenView } from '../../hooks/useOpenView.ts';

const columnHeader = 'flex items-center gap-2 py-0 px-1';
// Each column gets a quiet dot so columns tell apart at a glance; the title still names it.
const COLUMN_DOTS = ['bg-stone', 'bg-mustard', 'bg-sage', 'bg-slate', 'bg-rust'];

/** A card just added to `column`: the first key not in `keys` opens for typing. */
interface PendingCard {
  readonly column: string;
  readonly keys: readonly string[];
}

interface BoardViewProps {
  readonly view: OpenView;
  readonly data: ViewData;
  readonly columns: readonly BoardColumn[];
  readonly onOpenNote: (path: string) => void;
  /** Draws a database card's note in the side panel. */
  readonly renderCardPage?: CardPageRenderer;
}

/** A Kanban board: one column per value of a property, one card per note or database row (B-1 to B-7). */
export function BoardView({ view, data, columns, onOpenNote, renderCardPage }: BoardViewProps) {
  const { definition } = data;
  const drag = useCardDrag(view.moveCard);
  const scroller = useClampedScroll<HTMLDivElement>();
  // A new card's title is typed in place; a click opens the card's note.
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingCard | null>(null);
  if (pending !== null) {
    const fresh = columnKeys(columns, pending.column).find((key) => !pending.keys.includes(key));
    if (fresh !== undefined) {
      setPending(null);
      setEditingKey(fresh);
    }
  }

  if (definition.board.groupBy === null) {
    return <GroupPicker data={data} onSave={view.save} />;
  }

  const setColumns = (names: string[]) => {
    view.save({ ...definition, board: { ...definition.board, columns: names } });
  };

  async function addCard(column: string) {
    // In a note, a new card's title is typed in place; elsewhere the new note opens.
    if (view.isDatabase) setPending({ column, keys: columnKeys(columns, column) });
    const path = await view.newRow(column);
    if (path !== null && !view.isDatabase) onOpenNote(path);
  }

  function openCard(card: ViewRow) {
    if (view.isDatabase && renderCardPage !== undefined) setOpenKey(card.key);
    else onOpenNote(card.path);
  }

  // A card deleted or gone from the file closes its page.
  const openColumn = columns.find((column) => column.cards.some((card) => card.key === openKey));
  const openedCard = openColumn?.cards.find((card) => card.key === openKey);

  return (
    <div ref={scroller} className="flex flex-1 items-start gap-4 min-h-0 pb-4 overflow-auto">
      {columns.map((column, index) => {
        const isNoValue = column.value === NO_VALUE;
        // "No value" shows only while some card has no value, so a new board has just its own columns.
        if (column.hidden || (isNoValue && column.cards.length === 0)) return null;
        const names = savedColumnNames(columns);
        return (
          <section
            key={column.value}
            className="flex flex-none flex-col gap-2 w-(--board-column-width) p-2 rounded-lg bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
            data-board-column={column.value}
            aria-label={columnTitle(column)}
          >
            <ColumnHeader
              column={column}
              dot={COLUMN_DOTS[index % COLUMN_DOTS.length] ?? 'bg-stone'}
              canMoveLeft={!isNoValue && index > 0}
              canMoveRight={!isNoValue && index < names.length - 1}
              onMove={(delta) => { setColumns(moveItem(names, index, index + delta)); }}
              canRemove={!isNoValue}
              onRemove={() => { view.removeColumn(column.value); }}
              onRename={(to) => { view.renameColumn(column.value, to); }}
            />
            <div className="flex flex-col gap-2 min-h-10">
              {column.cards.map((card) =>
                card.key === editingKey ? (
                  <CardTitleEditor
                    key={card.key}
                    card={card}
                    onDone={(title) => {
                      setEditingKey(null);
                      if (title !== null) view.setTitle(card, title);
                    }}
                  />
                ) : (
                  <BoardCard
                    key={card.key}
                    card={card}
                    column={column.value}
                    definition={definition}
                    properties={data.properties}
                    drag={drag}
                    onOpen={openCard}
                    onDelete={view.isDatabase ? view.deleteRow : null}
                  />
                ),
              )}
              {drag.target?.column === column.value && drag.target.beforeKey === null && <DropLine />}
            </div>
            <button
              type="button"
              className="flex items-center gap-2 py-1 px-2 border-0 rounded-sm bg-transparent text-ink-faint hover:text-ink"
              onClick={() => { void addCard(column.value); }}>
              <Icon name="plus" />
              <span>Add card</span>
            </button>
          </section>
        );
      })}
      {renderCardPage !== undefined && openColumn !== undefined && openedCard !== undefined && (
        <CardPanel
          view={view}
          card={openedCard}
          statusKey={definition.board.groupBy}
          statusOptions={columns.map((option) => ({ value: option.value, label: columnTitle(option) }))}
          renderPage={renderCardPage}
          onClose={() => { setOpenKey(null); }}
        />
      )}
    </div>
  );
}

interface ColumnHeaderProps {
  readonly column: BoardColumn;
  /** The colour class of the column's dot. */
  readonly dot: string;
  readonly canMoveLeft: boolean;
  readonly canMoveRight: boolean;
  readonly onMove: (delta: number) => void;
  readonly canRemove: boolean;
  readonly onRemove: () => void;
  readonly onRename: (to: string) => void;
}

function ColumnHeader({ column, dot, canMoveLeft, canMoveRight, canRemove, onMove, onRemove, onRename }: ColumnHeaderProps) {
  const [renaming, setRenaming] = useState(false);
  if (renaming) {
    return (
      <form
        className={columnHeader}
        onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
          event.preventDefault();
          const input = event.currentTarget.elements.namedItem('name');
          const name = input instanceof HTMLInputElement ? input.value.trim() : '';
          setRenaming(false);
          if (name !== '' && name !== column.value) onRename(name);
        }}
      >
        <input
          name="name"
          className={`${styles.input} flex-1`}
          aria-label="Column name"
          defaultValue={column.value}
          // Shown because the user chose "Rename".
          autoFocus
          onBlur={() => { setRenaming(false); }}
          onKeyDown={(event) => { if (event.key === 'Escape') setRenaming(false); }}
        />
      </form>
    );
  }
  // Moves that can't happen are left out rather than greyed, so the menu stays short.
  const items: MenuItem[] = [];
  if (column.value !== NO_VALUE) items.push({ label: 'Rename', icon: 'pencil', onSelect: () => { setRenaming(true); } });
  if (canMoveLeft) items.push({ label: 'Move left', icon: 'arrowLeft', onSelect: () => { onMove(-1); } });
  if (canMoveRight) items.push({ label: 'Move right', icon: 'arrowRight', onSelect: () => { onMove(1); } });
  items.push({ label: 'Remove column', icon: 'trash', disabled: !canRemove, separatorBefore: items.length > 0, onSelect: onRemove });
  return (
    <header className={columnHeader}>
      <span className={`size-2 flex-none rounded-full ${dot}`} aria-hidden="true" />
      <h2 className="m-0 truncate text-base font-semibold">{columnTitle(column)}</h2>
      <span className="flex-1 text-ink-faint text-sm tabular-nums">{column.cards.length}</span>
      <Menu label={`${columnTitle(column)} column options`} items={items} />
    </header>
  );
}

/** Shown until the board knows which property makes its columns (B-1). */
function GroupPicker({ data, onSave }: { data: ViewData; onSave: (definition: ViewDefinition) => void }) {
  const { definition } = data;
  const choices = data.properties.filter((info) => info.kind !== 'url');
  return (
    <div className="flex flex-col items-start gap-3 py-6 px-0">
      <p className="max-w-(--text-max-width) m-0 text-ink-secondary">Pick the property whose values become the columns, such as status.</p>
      <select
        className={styles.select}
        aria-label="Column property"
        value=""
        onChange={(event) => {
          onSave({ ...definition, board: { ...definition.board, groupBy: event.target.value } });
        }}
      >
        <option value="">Choose a property…</option>
        {choices.map((info) => (
          <option key={info.name} value={info.name}>
            {info.name}
          </option>
        ))}
      </select>
    </div>
  );
}
