import type { Line } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { isolateHistory } from '@codemirror/commands';
import { parseTable, tableMarkdown, type TableShape } from '../../logic/tableCells.ts';
import { isMetaLine, type CellSize } from '../../logic/tableMeta.ts';
import { readCellMarkdown } from './cellRichText.ts';

/** Where a cell is in the table: row 0 is the header. */
export interface CellPlace {
  readonly row: number;
  readonly column: number;
}

/**
 * The table's lines in the note, from its comment line when it has one. The widget's
 * rows are those lines minus the comment line and the `| --- |` line.
 */
export function tableLines(view: EditorView, block: HTMLElement): { first: Line; last: Line } {
  const { doc } = view.state;
  const first = doc.lineAt(view.posAtDOM(block));
  const metaLines = isMetaLine(first.text) ? 1 : 0;
  const rowCount = block.querySelectorAll('tr').length;
  const last = doc.line(Math.min(doc.lines, first.number + metaLines + rowCount));
  return { first, last };
}

/**
 * The table as it shows now: cell text, sizes, font sizes and name from the page (typing and
 * dragging change them first); alignment, colour and select options from the note.
 */
export function readTable(view: EditorView, block: HTMLElement): TableShape {
  const { first, last } = tableLines(view, block);
  const saved = parseTable(view.state.sliceDoc(first.from, last.to));
  const rows = [...block.querySelectorAll('tr')];
  const header = rows[0] === undefined ? [] : [...rows[0].cells];
  return {
    rows: readCells(block),
    columns: header.map((cell, index) => ({
      width: pixels(cell.style.width),
      align: saved.columns[index]?.align ?? 'none',
      options: saved.columns[index]?.options ?? null,
    })),
    heights: rows.map((row) => pixels(row.style.height)),
    fontSizes: rows.map((row) => [...row.cells].map((cell) => fontSize(cell.dataset.size))),
    options: { ...saved.options, title: block.querySelector('.cm-table-title')?.textContent ?? saved.options.title },
  };
}

/** The Markdown of every cell as it shows now, with its marks written back as `**`, `*`, `~~` and `==`. */
export function readCells(block: HTMLElement): string[][] {
  const rows = [...block.querySelectorAll('tr')];
  return rows.map((row) => [...row.cells].map((cell) => (cell.dataset.select === 'true' ? cell.textContent : readCellMarkdown(cell))));
}

/**
 * Replaces the table's Markdown with `table`, then puts the caret in `focus` when given.
 * Each such change (a new row, a resize) is its own undo step.
 */
export function writeTable(view: EditorView, block: HTMLElement, table: TableShape, focus?: CellPlace) {
  const first = replaceTable(view, block, table, false);
  if (focus !== undefined) focusCell(view, first, focus);
}

/** Saves what was typed in the cells; typing close together undoes as one step, as in the text. */
export function saveTyping(view: EditorView, block: HTMLElement) {
  replaceTable(view, block, readTable(view, block), true);
}

/** Writes the table and returns where its lines start. */
function replaceTable(view: EditorView, block: HTMLElement, table: TableShape, typing: boolean): number {
  const { first, last } = tableLines(view, block);
  const current = view.state.sliceDoc(first.from, last.to);
  const text = tableMarkdown({ ...table, delimiter: parseTable(current).delimiter });
  if (text !== current) {
    view.dispatch({
      changes: { from: first.from, to: last.to, insert: text },
      userEvent: typing ? 'input.type' : 'input.table',
      annotations: typing ? [] : [isolateHistory.of('full')],
    });
  }
  return first.from;
}

/** Removes the whole table and puts the cursor where it was. */
export function deleteTable(view: EditorView, block: HTMLElement) {
  const { first, last } = tableLines(view, block);
  const to = Math.min(view.state.doc.length, last.to + 1);
  view.dispatch({ changes: { from: first.from, to }, selection: { anchor: first.from }, userEvent: 'delete.table' });
  view.focus();
}

function fontSize(value: string | undefined): CellSize {
  return value === 'small' || value === 'large' ? value : 'normal';
}

function pixels(size: string): number {
  return Number.parseInt(size, 10) || 0;
}

/** Puts the caret at the end of a cell of the table whose lines start at `tableStart`. */
export function focusCell(view: EditorView, tableStart: number, place: CellPlace) {
  const cell = findTableBlock(view, tableStart)?.querySelectorAll('tr')[place.row]?.cells[place.column];
  if (cell === undefined) return;

  cell.focus();
  if (!cell.isContentEditable) return;
  const selection = window.getSelection();
  selection?.selectAllChildren(cell);
  selection?.collapseToEnd();
}

/**
 * The table block whose lines start at `tableStart`. A change to a column's settings
 * draws the table again, so menus find it again by place rather than keep the old element.
 */
export function findTableBlock(view: EditorView, tableStart: number): HTMLElement | null {
  const blocks = view.contentDOM.querySelectorAll<HTMLElement>('.cm-table-block');
  return [...blocks].find((block) => view.posAtDOM(block) === tableStart) ?? null;
}

/** Moves the caret out of the table into the note's text above or below it. */
export function leaveTable(view: EditorView, block: HTMLElement, side: 'above' | 'below') {
  const { first, last } = tableLines(view, block);
  if (side === 'above') {
    moveAbove(view, first.number);
  } else {
    moveBelow(view, last.number);
  }
  view.focus();
}

// Text right next to a table joins it in Markdown, so the caret always lands with an
// empty line between, adding lines when the note has none there.

function moveAbove(view: EditorView, firstLine: number) {
  const { doc } = view.state;
  const before = firstLine > 1 ? doc.line(firstLine - 1) : null;
  if (before !== null && !isBlank(before)) {
    view.dispatch({ selection: { anchor: before.to } });
    return;
  }
  const textAbove = before !== null && before.number > 1 ? doc.line(before.number - 1) : null;
  if (textAbove !== null) {
    view.dispatch({ selection: { anchor: textAbove.to } });
    return;
  }
  const insert = before === null ? '\n\n' : '\n';
  view.dispatch({ changes: { from: 0, insert }, selection: { anchor: 0 } });
}

/** Puts the caret on a line of its own under the table that ends at line `lastLine`. */
export function moveBelow(view: EditorView, lastLine: number) {
  const { doc } = view.state;
  const after = lastLine < doc.lines ? doc.line(lastLine + 1) : null;
  if (after !== null && !isBlank(after)) {
    view.dispatch({ selection: { anchor: after.from } });
    return;
  }
  const textBelow = after !== null && after.number < doc.lines ? doc.line(after.number + 1) : null;
  if (textBelow !== null) {
    view.dispatch({ selection: { anchor: textBelow.from } });
    return;
  }
  const insert = after === null ? '\n\n' : '\n';
  view.dispatch({ changes: { from: doc.length, insert }, selection: { anchor: doc.length + insert.length }, scrollIntoView: true });
}

function isBlank(line: Line): boolean {
  return line.text.trim() === '';
}
