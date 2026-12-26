import type { EditorView } from '@codemirror/view';
import { snapSize } from '../../utils/tableShape.ts';
import { readTable, writeTable } from './tableEdits.ts';
import type { Axis } from '../../types.ts';

/** The narrowest a dragged column or row may get, in pixels. */
const MIN_WIDTH = 48;
const MIN_HEIGHT = 28;
/** A drag this close to another column's or row's size snaps to it, so sizes can match. */
const SNAP_DISTANCE = 6;

/**
 * Puts a drag handle on the right edge of every column and the bottom edge of every
 * row. They sit in a layer over the table, not in the cells, so they never get typed into.
 * Handles are kept while the shape stays, so a drag in progress keeps its handle.
 */
export function placeHandles(view: EditorView, block: HTMLElement) {
  const layer = block.querySelector<HTMLElement>('.cm-table-handles');
  const table = block.querySelector('table');
  if (layer === null || table === null) return;

  const columns = table.rows[0]?.cells.length ?? 0;
  const rows = table.rows.length;
  if (layer.children.length !== columns + rows) {
    const columnHandles = Array.from({ length: columns }, (_, index) => makeHandle(view, block, 'column', index));
    const rowHandles = Array.from({ length: rows }, (_, index) => makeHandle(view, block, 'row', index));
    layer.replaceChildren(...columnHandles, ...rowHandles);
  }

  const blockBox = block.getBoundingClientRect();
  const tableBox = table.getBoundingClientRect();
  const handles = [...layer.children] as HTMLElement[];
  [...(table.rows[0]?.cells ?? [])].forEach((cell, index) => {
    const style = handles[index]?.style;
    if (style === undefined) return;
    style.left = `${String(cell.getBoundingClientRect().right - blockBox.left)}px`;
    style.top = `${String(tableBox.top - blockBox.top)}px`;
    style.height = `${String(tableBox.height)}px`;
  });
  [...table.rows].forEach((row, index) => {
    const style = handles[columns + index]?.style;
    if (style === undefined) return;
    style.top = `${String(row.getBoundingClientRect().bottom - blockBox.top)}px`;
    style.left = `${String(tableBox.left - blockBox.left)}px`;
    style.width = `${String(tableBox.width)}px`;
  });
}

/** Sets a column's width on each of its cells, or lets it fit the text again when 0. */
export function setColumnWidth(table: HTMLTableElement, column: number, width: number) {
  const size = width > 0 ? `${String(width)}px` : '';
  for (const row of table.rows) {
    const cell = row.cells[column];
    if (cell === undefined) continue;
    cell.style.width = size;
    cell.style.minWidth = size;
    cell.style.maxWidth = size;
  }
}

/** Sets a row's height; text taller than it still shows, as in Notion. */
export function setRowHeight(table: HTMLTableElement, row: number, height: number) {
  const element = table.rows[row];
  if (element !== undefined) element.style.height = height > 0 ? `${String(height)}px` : '';
}

function makeHandle(view: EditorView, block: HTMLElement, axis: Axis, index: number): HTMLElement {
  const handle = document.createElement('div');
  handle.className = `cm-table-handle cm-table-handle-${axis}`;
  handle.setAttribute('aria-hidden', 'true');
  handle.addEventListener('pointerdown', (event) => { startDrag(view, block, axis, index, event); });
  // A double-click lets the column or row fit its text again.
  handle.addEventListener('dblclick', () => { resize(block, axis, index, 0); save(view, block); });
  return handle;
}

function startDrag(view: EditorView, block: HTMLElement, axis: Axis, index: number, event: PointerEvent) {
  const table = block.querySelector('table');
  const handle = event.currentTarget;
  if (table === null || !(handle instanceof HTMLElement) || event.button !== 0) return;
  event.preventDefault();

  const box = axis === 'column' ? table.rows[0]?.cells[index]?.getBoundingClientRect() : table.rows[index]?.getBoundingClientRect();
  if (box === undefined) return;
  const start = axis === 'column' ? event.clientX : event.clientY;
  const startSize = axis === 'column' ? box.width : box.height;
  const others = otherSizes(table, axis, index);
  handle.setPointerCapture(event.pointerId);

  const onMove = (move: PointerEvent) => {
    const now = axis === 'column' ? move.clientX : move.clientY;
    resize(block, axis, index, snapSize(startSize + now - start, others, SNAP_DISTANCE));
    placeHandles(view, block);
  };
  const onUp = () => {
    handle.removeEventListener('pointermove', onMove);
    handle.removeEventListener('pointerup', onUp);
    save(view, block);
  };
  handle.addEventListener('pointermove', onMove);
  handle.addEventListener('pointerup', onUp);
}

/** The sizes of the other columns or rows, measured once as the drag starts. */
function otherSizes(table: HTMLTableElement, axis: Axis, index: number): number[] {
  const elements = axis === 'column' ? [...(table.rows[0]?.cells ?? [])] : [...table.rows];
  const others = elements.filter((_, at) => at !== index);
  return others.map((element) => {
    const box = element.getBoundingClientRect();
    return axis === 'column' ? box.width : box.height;
  });
}

function resize(block: HTMLElement, axis: Axis, index: number, size: number) {
  const table = block.querySelector('table');
  if (table === null) return;
  if (axis === 'column') {
    setColumnWidth(table, index, size > 0 ? Math.round(Math.max(MIN_WIDTH, size)) : 0);
  } else {
    setRowHeight(table, index, size > 0 ? Math.round(Math.max(MIN_HEIGHT, size)) : 0);
  }
}

function save(view: EditorView, block: HTMLElement) {
  writeTable(view, block, readTable(view, block));
  placeHandles(view, block);
}
