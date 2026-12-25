import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { PropertyValue, RowGroup, ViewData, ViewDefinition, ViewRow } from '../../../../shared/ipc/index.ts';
import { Icon, styles as sharedStyles } from '../../../../shared/components/ui/index.ts';
import { moveCell, type CellPosition } from '../../logic/grid.ts';
import { ListHeader } from './ListHeader.tsx';
import { CardPanel, type CardPageRenderer, type StatusOption } from '../CardPanel.tsx';
import { PropertyCell } from './PropertyCell.tsx';
import type { OpenView } from '../../hooks/useOpenView.ts';
import { listRow } from '../styles.ts';
import { isChecked, sameValue } from '../../logic/values.ts';
import { UNTITLED } from '../../logic/board.ts';

const cell = 'flex items-center min-w-0 min-h-[calc(var(--control-height)+var(--space-2))] px-2';
// The active cell's ring shows only while the table has focus, like a native table.
const activeCell =
  'bg-hover group-focus-within/table:rounded-sm group-focus-within/table:shadow-[inset_0_0_0_1px_var(--accent)]';

// Default widths in pixels; a width the user drags is saved in the view file (L-2).
const TITLE_WIDTH = 280;
const COLUMN_WIDTH = 160;

interface ListViewProps {
  readonly view: OpenView;
  readonly data: ViewData;
  readonly groups: readonly RowGroup[];
  readonly onOpenNote: (path: string) => void;
  /** Draws a row's note in the side panel. Without it, a row opens in place of the page. */
  readonly renderCardPage?: CardPageRenderer;
}

/**
 * Notes as rows, properties as columns. Arrows move, Enter edits, and a title (click, Enter or
 * Space) opens the row's note beside the list (L-2, L-5, L-7). ⌘⌫ archives the row.
 */
export function ListView({ view, data, groups, onOpenNote, renderCardPage }: ListViewProps) {
  const { definition, properties } = data;
  const gridId = useId();
  const grid = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<CellPosition>({ row: 0, column: 0 });
  const [editing, setEditing] = useState(false);
  const [resizing, setResizing] = useState<Readonly<Record<string, number>>>({});
  const [openKey, setOpenKey] = useState<string | null>(null);
  // A new row opens in the panel once the index has it.
  const [pendingPath, setPendingPath] = useState<string | null>(null);

  const rows = groups.flatMap((group) => group.rows);
  if (pendingPath !== null) {
    const fresh = rows.find((row) => row.path === pendingPath);
    if (fresh !== undefined) {
      setPendingPath(null);
      setOpenKey(fresh.key);
    }
  }
  const openedRow = rows.find((row) => row.key === openKey);
  const columnCount = definition.columns.length + 1;
  const activeRow = rows[Math.min(active.row, rows.length - 1)];
  const cellId = (row: number, column: number) => `${gridId}-${String(row)}-${String(column)}`;

  useEffect(() => {
    const id = `${gridId}-${String(active.row)}-${String(active.column)}`;
    document.getElementById(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [gridId, active]);

  function save(next: ViewDefinition) {
    setResizing({});
    view.save(next);
  }

  function commit(row: ViewRow, property: string, value: PropertyValue | null) {
    setEditing(false);
    grid.current?.focus();
    if (value === null || sameValue(row.properties[property], value)) return;
    view.setProperty(row, property, value);
  }

  function openRow(row: ViewRow) {
    if (renderCardPage === undefined) onOpenNote(row.path);
    else setOpenKey(row.key);
  }

  async function addRow() {
    const path = await view.newRow(null);
    if (path === null) return;
    if (renderCardPage === undefined) onOpenNote(path);
    else setPendingPath(path);
  }

  /** Enter on a title opens its note; on a checkbox it toggles; elsewhere it edits. */
  function activate(position: CellPosition) {
    const row = rows[position.row];
    if (row === undefined) return;
    if (position.column === 0) {
      openRow(row);
      return;
    }
    const property = definition.columns[position.column - 1]?.property;
    if (property === undefined) return;
    const kind = properties.find((info) => info.name === property)?.kind;
    if (kind === 'checkbox') view.setProperty(row, property, { type: 'bool', value: !isChecked(row.properties[property]) });
    else setEditing(true);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (editing) return;
    const moved = moveCell(active, event.key, rows.length, columnCount);
    if (moved !== null) {
      event.preventDefault();
      setActive(moved);
    } else if (event.key === 'Enter' || event.key === 'F2') {
      event.preventDefault();
      activate(active);
    } else if (event.key === 'Backspace' && event.metaKey && view.isDatabase && activeRow !== undefined) {
      event.preventDefault();
      view.deleteRow(activeRow);
    } else if (event.key === ' ' && activeRow !== undefined) {
      event.preventDefault();
      openRow(activeRow);
    }
  }

  const widths = [
    `${String(TITLE_WIDTH)}px`,
    ...definition.columns.map((column) => `${String(resizing[column.property] ?? column.width ?? COLUMN_WIDTH)}px`),
    'minmax(var(--space-10), 1fr)',
  ];
  const style = { '--list-columns': widths.join(' ') } as CSSProperties;
  const groupStarts = groups.map((_, index) => groups.slice(0, index).reduce((sum, group) => sum + group.rows.length, 0));

  return (
    <div className="flex flex-1 flex-col items-start min-h-0">
      <div
        ref={grid}
        className="group/table self-stretch min-w-0 max-h-full overflow-auto border-b border-rule focus-visible:outline-none"
        role="grid"
        tabIndex={0}
        aria-label={definition.name}
        aria-rowcount={rows.length + 1}
        aria-activedescendant={rows.length > 0 ? cellId(active.row, active.column) : undefined}
        style={style}
        onKeyDown={onKeyDown}
      >
        <ListHeader
          definition={definition}
          properties={properties}
          onResizing={(property, width) => {
            setResizing((current) => ({ ...current, [property]: width }));
          }}
          onSave={save}
        />
        {groups.map((group, groupIndex) => (
          <div key={group.value} role="rowgroup">
            {definition.groupBy !== null && (
              <div className="flex items-baseline gap-2 pt-4 px-2 pb-2 border-t border-rule font-medium" role="row">
                <span role="rowheader">{group.value === '' ? 'No value' : group.value}</span>
                <span className="text-ink-secondary text-sm tabular-nums">{group.rows.length}</span>
              </div>
            )}
            {group.rows.map((row, rowIndex) => {
              const number = (groupStarts[groupIndex] ?? 0) + rowIndex;
              return (
                <div key={`${group.value}/${row.path}/${row.key}`} className={`${listRow} group/row`} role="row">
                  {[null, ...definition.columns].map((column, columnIndex) => {
                    const isActive = number === active.row && columnIndex === active.column;
                    const property = column?.property ?? 'title';
                    return (
                      <div
                        key={property}
                        id={cellId(number, columnIndex)}
                        role="gridcell"
                        className={isActive ? `${cell} ${activeCell}` : cell}
                        aria-selected={isActive}
                        onClick={() => {
                          // A title opens at once; other cells edit on a second click.
                          const opensNow = columnIndex === 0 || (isActive && !editing);
                          setActive({ row: number, column: columnIndex });
                          if (opensNow) activate({ row: number, column: columnIndex });
                        }}
                      >
                        {column === null ? (
                          <span className={row.title === UNTITLED ? 'truncate font-medium text-ink-faint cursor-pointer' : 'truncate font-medium cursor-pointer hover:underline'}>
                            {row.title}
                          </span>
                        ) : (
                          <PropertyCell
                            value={row.properties[property]}
                            info={properties.find((info) => info.name === property)}
                            editing={isActive && editing}
                            onCommit={(value) => {
                              commit(row, property, value);
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                  {view.isDatabase && (
                    <div role="gridcell" className={`${cell} justify-end`}>
                      <button
                        type="button"
                        className={`${sharedStyles.iconButtonShape} size-6 opacity-0 group-hover/row:opacity-100 focus-visible:opacity-100`}
                        aria-label={`Delete ${row.title}`}
                        title="Delete row"
                        tabIndex={-1}
                        onClick={(event) => {
                          event.stopPropagation();
                          view.deleteRow(row);
                        }}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {view.isDatabase && (
        <button
          type="button"
          className="flex items-center gap-2 py-2 px-2 border-0 rounded-sm bg-transparent text-ink-faint hover:text-ink"
          onClick={() => { void addRow(); }}
        >
          <Icon name="plus" />
          <span>New</span>
        </button>
      )}
      {rows.length === 0 && !view.isDatabase && <p className="text-ink-secondary">No notes match this view.</p>}
      {renderCardPage !== undefined && openedRow !== undefined && (
        <CardPanel
          view={view}
          card={openedRow}
          statusKey={definition.groupBy}
          statusOptions={groupOptions(groups)}
          renderPage={renderCardPage}
          onClose={() => {
            setOpenKey(null);
            grid.current?.focus();
          }}
        />
      )}
    </div>
  );
}

/** The list's groups as Status choices, always with "No value". */
function groupOptions(groups: readonly RowGroup[]): StatusOption[] {
  const options = groups.map((group) => ({ value: group.value, label: group.value === '' ? 'No value' : group.value }));
  return options.some((option) => option.value === '') ? options : [...options, { value: '', label: 'No value' }];
}
