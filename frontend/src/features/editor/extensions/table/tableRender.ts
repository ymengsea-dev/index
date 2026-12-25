import type { TableText } from '../../logic/tableCells.ts';
import { readCellMarkdown, renderCellText } from './cellRichText.ts';
import { tag } from './selectPicker.ts';
import { setColumnWidth, setRowHeight } from './tableResize.ts';

/** The table-wide tint. */
export function applyLook(block: HTMLElement, text: TableText) {
  const { color } = text.options;
  if (color === null) block.style.removeProperty('--table-tint');
  else block.style.setProperty('--table-tint', `var(--${color})`);
}

/** Column widths, row heights and each cell's text size. */
export function applySizes(table: HTMLTableElement, text: TableText) {
  text.columns.forEach((column, index) => { setColumnWidth(table, index, column.width); });
  text.heights.forEach((height, row) => { setRowHeight(table, row, height); });
  text.fontSizes.forEach((sizes, row) => {
    sizes.forEach((size, column) => {
      const cell = table.rows[row]?.cells[column];
      if (cell === undefined) return;
      if (size === 'normal') delete cell.dataset.size;
      else cell.dataset.size = size;
    });
  });
}

export function makeRow(index: number, values: readonly string[], text: TableText): HTMLTableRowElement {
  const row = document.createElement('tr');
  values.forEach((value, column) => {
    const cell = document.createElement(index === 0 ? 'th' : 'td');
    const align = text.columns[column]?.align ?? 'none';
    if (align !== 'none') cell.style.textAlign = align;
    cell.style.verticalAlign = text.options.valign;
    fillCell(cell, value, index, text, column);
    row.append(cell);
  });
  return row;
}

/**
 * Whether a cell already shows `value`, so typing isn't interrupted. Compared trimmed:
 * the Markdown drops a space just typed at the end.
 */
export function showsValue(cell: HTMLTableCellElement, value: string): boolean {
  if (cell.dataset.select === 'true') return cell.textContent === value;
  return readCellMarkdown(cell).trim() === value;
}

/**
 * Text cells are typed in and show their marks (bold, italic…) without the Markdown
 * markers. Body cells of a select column show a tag and open a picker.
 */
export function fillCell(cell: HTMLTableCellElement, value: string, row: number, text: TableText, column: number) {
  const options = text.columns[column]?.options ?? null;
  if (row === 0 || options === null) {
    // Not `plaintext-only`: the cell holds marked text. Pasting still inserts plain text (tableWidget.ts).
    cell.contentEditable = 'true';
    renderCellText(cell, value);
    return;
  }
  cell.contentEditable = 'false';
  cell.tabIndex = 0;
  cell.dataset.select = 'true';
  const option = options.find((candidate) => candidate.name === value);
  cell.replaceChildren(value === '' ? '' : tag(value, option?.color ?? 'stone'));
}
