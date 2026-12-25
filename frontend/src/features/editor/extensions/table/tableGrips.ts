import type { EditorView } from '@codemirror/view';
import { iconPath } from '../../../../shared/components/ui/index.ts';
import { makeAdders } from './tableAdders.ts';
import { openColumnMenu, openRowMenu } from './tableMenu.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** How near a table edge the pointer must be for that edge's grip to show, in pixels. */
const EDGE_DISTANCE = 16;

/** The pills on the table's edges: menus on the top and left, adders on the bottom and right. */
interface Grips {
  readonly column: HTMLElement;
  readonly row: HTMLElement;
  readonly addRow: HTMLElement;
  readonly addColumn: HTMLElement;
}

/**
 * Pills on the edges of the cell under the pointer, like Notion, each shown only while the
 * pointer is near its edge. Top and left open the column's and row's menus (insert, delete);
 * bottom and right add a row or a column at the end.
 */
export function makeGrips(view: EditorView, block: HTMLElement): HTMLElement[] {
  const column = gripButton('column', 'Column options');
  const row = gripButton('row', 'Row options');
  column.addEventListener('click', () => { openColumnMenu(view, block, column, Number(column.dataset.index ?? 0)); });
  row.addEventListener('click', () => { openRowMenu(view, block, row, Number(row.dataset.index ?? 0)); });
  const adders = makeAdders(view, block);
  const grips = { column, row, addRow: adders.row, addColumn: adders.column };
  block.addEventListener('pointermove', (event) => { followPointer(block, event, grips); });
  return [column, row, adders.row, adders.column];
}

/**
 * Moves the pills to the row and column under the pointer, and shows each one only near its
 * edge. Found by position, not by the element hit: the resize strips lie over the cell edges.
 */
function followPointer(block: HTMLElement, event: PointerEvent, grips: Grips) {
  // Over a pill: leave the pills where they are, so it can be clicked.
  if (event.target instanceof Element && event.target.closest('.cm-table-grip') !== null) return;
  const table = block.querySelector('table');
  if (table === null) return;
  const tableBox = table.getBoundingClientRect();
  const { clientX: x, clientY: y } = event;
  const nearTable =
    x >= tableBox.left - EDGE_DISTANCE && x <= tableBox.right + EDGE_DISTANCE && y >= tableBox.top - EDGE_DISTANCE && y <= tableBox.bottom + EDGE_DISTANCE;
  const rowElement = nearTable ? closestRow(table, y) : undefined;
  const cell = rowElement === undefined ? undefined : closestCell(rowElement, x);
  if (rowElement === undefined || cell === undefined) {
    showPills(block, false, false, false, false);
    return;
  }

  const blockBox = block.getBoundingClientRect();
  const cellBox = cell.getBoundingClientRect();
  const cellCentreX = cellBox.left + cellBox.width / 2 - blockBox.left;
  const cellCentreY = cellBox.top + cellBox.height / 2 - blockBox.top;
  grips.column.dataset.index = String(cell.cellIndex);
  grips.row.dataset.index = String(rowElement.rowIndex);
  place(grips.column, cellCentreX, tableBox.top - blockBox.top);
  place(grips.row, tableBox.left - blockBox.left, cellCentreY);
  place(grips.addRow, cellCentreX, tableBox.bottom - blockBox.top);
  place(grips.addColumn, tableBox.right - blockBox.left, cellCentreY);
  showPills(
    block,
    Math.abs(y - tableBox.top) <= EDGE_DISTANCE,
    Math.abs(x - tableBox.left) <= EDGE_DISTANCE,
    Math.abs(y - tableBox.bottom) <= EDGE_DISTANCE,
    Math.abs(x - tableBox.right) <= EDGE_DISTANCE,
  );
}

function showPills(block: HTMLElement, column: boolean, row: boolean, addRow: boolean, addColumn: boolean) {
  block.toggleAttribute('data-column-grip', column);
  block.toggleAttribute('data-row-grip', row);
  block.toggleAttribute('data-add-row', addRow);
  block.toggleAttribute('data-add-column', addColumn);
}

/** The row level with `y`, or the first or last row when `y` is just above or below the table. */
function closestRow(table: HTMLTableElement, y: number): HTMLTableRowElement | undefined {
  const rows = [...table.rows];
  return rows.find((row) => y <= row.getBoundingClientRect().bottom) ?? rows.at(-1);
}

function closestCell(row: HTMLTableRowElement, x: number): HTMLTableCellElement | undefined {
  const cells = [...row.cells];
  return cells.find((cell) => x <= cell.getBoundingClientRect().right) ?? cells.at(-1);
}

/** Centres a pill on a point of the table's edge; CSS moves it back by half its size. */
function place(pill: HTMLElement, left: number, top: number) {
  pill.style.left = `${String(left)}px`;
  pill.style.top = `${String(top)}px`;
}

function gripButton(axis: 'column' | 'row', label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `cm-table-grip cm-table-grip-${axis}`;
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-haspopup', 'menu');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath('more'));
  svg.append(path);
  button.append(svg);
  return button;
}
