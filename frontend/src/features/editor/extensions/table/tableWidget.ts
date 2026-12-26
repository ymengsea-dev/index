import { WidgetType, type EditorView } from '@codemirror/view';
import { iconPath } from '../../../../shared/components/ui/iconPaths.ts';
import { parseTable } from '../../utils/tableCells.ts';
import { openSelectPicker } from './selectPicker.ts';
import { readCells, saveTyping } from './tableEdits.ts';
import { makeGrips } from './tableGrips.ts';
import { cellPlace, handleCellKey } from './tableKeys.ts';
import { openTableMenu } from './tableMenu.ts';
import { applyLook, applySizes, fillCell, makeRow, showsValue } from './tableRender.ts';
import { placeHandles } from './tableResize.ts';
import { makeTitle, syncTitle } from './tableTitle.ts';
import type { TableText } from '../../types.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** A Markdown table drawn as editable cells, with its name, a settings menu at the top right, resize handles, grips and add strips. */
export class TableWidget extends WidgetType {
  readonly source: string;

  constructor(source: string) {
    super();
    this.source = source;
  }

  override eq(other: TableWidget): boolean {
    return other.source === this.source;
  }

  toDOM(view: EditorView): HTMLElement {
    const text = parseTable(this.source);
    const block = document.createElement('div');
    block.className = 'cm-table-block';
    block.dataset.look = lookOf(text);
    applyLook(block, text);

    const table = document.createElement('table');
    table.className = 'cm-table';
    for (const [index, cells] of text.rows.entries()) table.append(makeRow(index, cells, text));
    applySizes(table, text);
    const scroller = document.createElement('div');
    scroller.className = 'cm-table-scroll';
    scroller.append(table);
    const handles = document.createElement('div');
    handles.className = 'cm-table-handles';

    if (text.options.showTitle) block.append(makeTitle(view, block, text.options.title));
    block.append(menuButton(), scroller, handles, ...makeGrips(view, block));
    listen(view, block);
    return block;
  }

  /**
   * Keeps the cells (and the caret in them) when only text, the name or sizes changed,
   * as while typing. Any other setting draws the table again.
   */
  override updateDOM(dom: HTMLElement, view: EditorView): boolean {
    const text = parseTable(this.source);
    const shown = readCells(dom);
    const sameShape = shown.length === text.rows.length && shown.every((cells, index) => cells.length === text.rows[index]?.length);
    const table = dom.querySelector('table');
    if (!sameShape || table === null || dom.dataset.look !== lookOf(text)) return false;

    text.rows.forEach((values, row) => {
      values.forEach((value, column) => {
        const cell = table.rows[row]?.cells[column];
        if (cell !== undefined && !showsValue(cell, value)) fillCell(cell, value, row, text, column);
      });
    });
    syncTitle(dom, text.options.title);
    applySizes(table, text);
    placeHandles(view, dom);
    return true;
  }

  // The cells, handles, grips and menu handle their own events.
  override ignoreEvent(): boolean {
    return true;
  }
}

/** Everything but the cell text, the name and sizes, so `updateDOM` knows when to draw again. */
function lookOf(text: TableText): string {
  const columns = text.columns.map((column) => ({ align: column.align, options: column.options }));
  return JSON.stringify({ ...text.options, title: null, columns });
}

function listen(view: EditorView, block: HTMLElement) {
  block.addEventListener('input', (event) => {
    if (event instanceof InputEvent && event.isComposing) return;
    saveTyping(view, block);
  });
  // Cells hold marked text, so a paste would bring in its styles; only its plain text goes in.
  block.addEventListener('paste', (event) => {
    const text = event.clipboardData?.getData('text/plain') ?? '';
    const selection = window.getSelection();
    if (cellPlace(event.target instanceof Element ? event.target.closest('th, td') : null) === null || selection === null) return;
    event.preventDefault();
    const range = selection.getRangeAt(0);
    range.deleteContents();
    range.insertNode(document.createTextNode(text.replaceAll(/\s*\n\s*/g, ' ')));
    range.collapse(false);
    saveTyping(view, block);
  });
  // Khmer, Chinese and Japanese input write once the word is chosen.
  block.addEventListener('compositionend', () => { saveTyping(view, block); });
  block.addEventListener('keydown', (event) => { handleCellKey(view, block, event); });
  block.addEventListener('click', (event) => {
    const place = cellPlace(event.target instanceof Element ? event.target.closest('td') : null);
    const cell = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-select=true]') : null;
    if (place !== null && cell !== null) openSelectPicker(view, block, place);
  });
  // Placed on hover, when they show, so they follow the table's size as it is now.
  block.addEventListener('pointerenter', () => { placeHandles(view, block); });
  block.querySelector('.cm-table-scroll')?.addEventListener('scroll', () => { placeHandles(view, block); });
  block.querySelector('.cm-table-menu')?.addEventListener('click', (event) => {
    if (event.currentTarget instanceof HTMLElement) openTableMenu(view, block, event.currentTarget);
  });
}

function menuButton(): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'cm-table-menu';
  button.title = 'Table options';
  button.setAttribute('aria-label', 'Table options');
  button.setAttribute('aria-haspopup', 'menu');
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath('sliders'));
  svg.append(path);
  button.append(svg);
  return button;
}
