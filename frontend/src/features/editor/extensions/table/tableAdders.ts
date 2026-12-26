import type { EditorView } from '@codemirror/view';
import { iconPath } from '../../../../shared/components/ui/iconPaths.ts';
import { insertColumn, insertRow } from '../../utils/tableShape.ts';
import { readTable, writeTable } from './tableEdits.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * The pills on the table's bottom and right edges, styled like the row and column grips
 * and placed by tableGrips.ts. Each adds a row or a column at the end and puts the caret in its first new cell.
 */
export function makeAdders(view: EditorView, block: HTMLElement): { row: HTMLElement; column: HTMLElement } {
  const row = adder('row', 'Add a row');
  const column = adder('column', 'Add a column');
  row.addEventListener('click', () => {
    const table = readTable(view, block);
    const last = table.rows.length;
    writeTable(view, block, insertRow(table, last), { row: last, column: 0 });
  });
  column.addEventListener('click', () => {
    const table = readTable(view, block);
    const last = table.columns.length;
    writeTable(view, block, insertColumn(table, last), { row: 0, column: last });
  });
  return { row, column };
}

function adder(axis: 'row' | 'column', label: string): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `cm-table-grip cm-table-grip-add-${axis}`;
  button.title = label;
  button.setAttribute('aria-label', label);
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath('plus'));
  svg.append(path);
  button.append(svg);
  return button;
}
