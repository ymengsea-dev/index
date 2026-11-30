import { runScopeHandlers, type EditorView } from '@codemirror/view';
import type { TableShape } from '../../logic/tableCells.ts';
import { deleteRow, insertRow, withCell } from '../../logic/tableShape.ts';
import type { Mark } from '../../logic/inlineMarks.ts';
import { toggleCellMark } from './cellToolbar.ts';
import { openSelectPicker } from './selectPicker.ts';
import { focusCell, leaveTable, readTable, tableLines, writeTable, type CellPlace } from './tableEdits.ts';

/** ⌘ keys the cell keeps for itself: select all, copy, paste and cut stay inside it. */
const CELL_SHORTCUTS = new Set(['a', 'c', 'v', 'x']);

/**
 * Keys inside a cell, like a spreadsheet: Tab and Enter move on (adding a row at the
 * end), the arrows move up and down and leave at the edges, Escape leaves below.
 */
export function handleCellKey(view: EditorView, block: HTMLElement, event: KeyboardEvent) {
  if (event.isComposing) return;
  const place = cellPlace(event.target);
  // Outside a cell (the name, a grip), only ⌘Z and the like still reach the editor.
  const handled = place === null ? runEditorShortcut(view, event) : runCellKey(view, block, event, place);
  if (handled) event.preventDefault();
}

function runCellKey(view: EditorView, block: HTMLElement, event: KeyboardEvent, place: CellPlace): boolean {
  const table = readTable(view, block);
  const lastRow = table.rows.length - 1;
  const width = table.rows[0]?.length ?? 0;
  const tableStart = tableLines(view, block).first.from;
  const { row, column } = place;

  if (isSelectCell(event.target) && runSelectKey(view, block, event, table, place)) return true;
  if (runMarkShortcut(view, block, event)) return true;
  switch (event.key) {
    case 'Tab':
      if (event.shiftKey) return moveTo(view, tableStart, previousCell(place, width));
      if (row === lastRow && column === width - 1) return addRow(view, block, table);
      return moveTo(view, tableStart, nextCell(place, width));
    case 'Enter':
      if (row === lastRow) return addRow(view, block, table, column);
      return moveTo(view, tableStart, { row: row + 1, column });
    case 'ArrowUp':
      if (row === 0) return leave(view, block, 'above');
      return moveTo(view, tableStart, { row: row - 1, column });
    case 'ArrowDown':
      if (row === lastRow) return leave(view, block, 'below');
      return moveTo(view, tableStart, { row: row + 1, column });
    case 'Escape':
      return leave(view, block, 'below');
    case 'Backspace':
      return deleteEmptyRow(view, block, table, place);
    default:
      return runEditorShortcut(view, event);
  }
}

/** A select cell takes no typing: Enter or Space opens its options, Backspace clears it. */
function runSelectKey(view: EditorView, block: HTMLElement, event: KeyboardEvent, table: TableShape, place: CellPlace): boolean {
  if (event.key === 'Enter' || event.key === ' ') {
    openSelectPicker(view, block, place);
    return true;
  }
  if (event.key === 'Backspace' || event.key === 'Delete') {
    writeTable(view, block, withCell(table, place.row, place.column, ''), place);
    return true;
  }
  return false;
}

/** ⌘B, ⌘I, ⌘⇧X and ⌘⇧H mark the selected text, as the format bar does, instead of the browser's own bold. */
function runMarkShortcut(view: EditorView, block: HTMLElement, event: KeyboardEvent): boolean {
  const cell = event.target;
  if (!(cell instanceof HTMLTableCellElement) || !(event.metaKey || event.ctrlKey)) return false;
  const mark = markForKey(event.key.toLowerCase(), event.shiftKey);
  if (mark === null) return false;
  toggleCellMark(view, block, cell, mark);
  return true;
}

function markForKey(key: string, shift: boolean): Mark | null {
  if (!shift && key === 'b') return 'bold';
  if (!shift && key === 'i') return 'italic';
  if (shift && key === 'x') return 'strike';
  if (shift && key === 'h') return 'highlight';
  return null;
}

function isSelectCell(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.dataset.select === 'true';
}

function addRow(view: EditorView, block: HTMLElement, table: TableShape, column = 0): boolean {
  const end = table.rows.length;
  writeTable(view, block, insertRow(table, end), { row: end, column });
  return true;
}

/** Backspace in a body row with nothing in it removes the row, like deleting an empty line. */
function deleteEmptyRow(view: EditorView, block: HTMLElement, table: TableShape, place: CellPlace): boolean {
  const cells = table.rows[place.row] ?? [];
  const isEmpty = cells.every((text) => text.trim() === '');
  if (place.row === 0 || !isEmpty) return false;

  writeTable(view, block, deleteRow(table, place.row), { row: place.row - 1, column: place.column });
  return true;
}

function moveTo(view: EditorView, tableStart: number, place: CellPlace | null): boolean {
  if (place !== null) focusCell(view, tableStart, place);
  return true;
}

function leave(view: EditorView, block: HTMLElement, side: 'above' | 'below'): boolean {
  leaveTable(view, block, side);
  return true;
}

/** ⌘Z, ⌘S and the like still reach the editor's keymaps while a cell has the caret. */
function runEditorShortcut(view: EditorView, event: KeyboardEvent): boolean {
  const isShortcut = event.metaKey || event.ctrlKey;
  if (!isShortcut || CELL_SHORTCUTS.has(event.key.toLowerCase())) return false;
  return runScopeHandlers(view, event, 'editor');
}

function nextCell({ row, column }: CellPlace, width: number): CellPlace {
  return column < width - 1 ? { row, column: column + 1 } : { row: row + 1, column: 0 };
}

function previousCell({ row, column }: CellPlace, width: number): CellPlace | null {
  if (column > 0) return { row, column: column - 1 };
  return row > 0 ? { row: row - 1, column: width - 1 } : null;
}

/** The row and column of the cell an event came from, or null when it came from elsewhere. */
export function cellPlace(target: EventTarget | null): CellPlace | null {
  if (!(target instanceof HTMLTableCellElement)) return null;
  const row = target.parentElement;
  if (!(row instanceof HTMLTableRowElement)) return null;
  return { row: row.rowIndex, column: target.cellIndex };
}
