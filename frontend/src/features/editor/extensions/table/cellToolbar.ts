import { ViewPlugin, type EditorView } from '@codemirror/view';
import { hasMark, MARK_ORDER, toggleMark, type Mark } from '../../logic/inlineMarks.ts';
import type { CellSize } from '../../logic/tableMeta.ts';
import { alignColumn, withFontSize } from '../../logic/tableShape.ts';
import { fillToolbar, floatingBar, makeToolbar, placeToolbar, type SizeChoice, type TextAlign, type ToolbarState } from '../format/selectionToolbar.ts';
import { readRuns, renderRuns, selectionOffsets, selectOffsets } from './cellRichText.ts';
import { readTable, writeTable } from './tableEdits.ts';
import { cellPlace } from './tableKeys.ts';

const CELL_SIZES: readonly SizeChoice[] = [
  { value: 'small', label: 'Small text', glyph: 'A', className: 'text-xs' },
  { value: 'normal', label: 'Normal text', glyph: 'A', className: 'text-base' },
  { value: 'large', label: 'Large text', glyph: 'A', className: 'text-lg' },
];

interface SelectedCell {
  readonly block: HTMLElement;
  readonly cell: HTMLTableCellElement;
}

let shown: { element: HTMLElement; target: SelectedCell } | null = null;

/** Shows the format bar while text is selected in a cell of this editor's tables. */
export const cellToolbar = ViewPlugin.define((view) => {
  const onSelection = () => { syncToolbar(view); };
  document.addEventListener('selectionchange', onSelection);
  return {
    destroy() {
      document.removeEventListener('selectionchange', onSelection);
      hideToolbar();
    },
  };
});

/** Turns a mark on or off for the selected text in a cell, as the bar and ⌘B do. */
export function toggleCellMark(view: EditorView, block: HTMLElement, cell: HTMLTableCellElement, mark: Mark) {
  const offsets = selectionOffsets(cell);
  if (offsets === null || offsets.start === offsets.end) return;
  renderRuns(cell, toggleMark(readRuns(cell), offsets.start, offsets.end, mark));
  selectOffsets(cell, offsets.start, offsets.end);
  writeTable(view, block, readTable(view, block));
}

function setCellSize(view: EditorView, target: SelectedCell, size: CellSize) {
  const place = cellPlace(target.cell);
  if (place === null) return;
  writeTable(view, target.block, withFontSize(readTable(view, target.block), place.row, place.column, size));
  syncToolbar(view);
}

/** Aligns the selected cell's whole column: Markdown keeps alignment per column. */
function setCellAlign(view: EditorView, target: SelectedCell, align: TextAlign) {
  const place = cellPlace(target.cell);
  if (place === null) return;
  writeTable(view, target.block, alignColumn(readTable(view, target.block), place.column, align));
  syncToolbar(view);
}

function syncToolbar(view: EditorView) {
  const target = selectedCell(view);
  const offsets = target === null ? null : selectionOffsets(target.cell);
  if (target === null || offsets === null || offsets.start === offsets.end) {
    hideToolbar();
    return;
  }
  const actions = {
    toggle: (mark: Mark) => { toggleCellMark(view, target.block, target.cell, mark); },
    setSize: (value: string) => { setCellSize(view, target, value as CellSize); },
    setAlign: (align: TextAlign) => { setCellAlign(view, target, align); },
  };
  const state = toolbarState(view, target, offsets.start, offsets.end);
  if (shown === null) {
    shown = { element: makeToolbar(state, actions), target };
    shown.element.classList.add(...floatingBar);
    document.body.append(shown.element);
  } else {
    shown.target = target;
    fillToolbar(shown.element, state, actions);
  }
  const range = window.getSelection()?.getRangeAt(0);
  if (range !== undefined) placeToolbar(shown.element, range.getBoundingClientRect());
}

function toolbarState(view: EditorView, target: SelectedCell, start: number, end: number): ToolbarState {
  const { cell } = target;
  const runs = readRuns(cell);
  const marks = new Set(MARK_ORDER.filter((mark) => hasMark(runs, start, end, mark)));
  const column = cellPlace(cell)?.column ?? 0;
  const align = readTable(view, target.block).columns[column]?.align ?? 'none';
  // A plain `---` column shows left.
  return { marks, sizes: CELL_SIZES, size: cell.dataset.size ?? 'normal', align: align === 'none' ? 'left' : align };
}

/** The editable cell that holds the whole selection, in this editor. */
function selectedCell(view: EditorView): SelectedCell | null {
  const selection = window.getSelection();
  const anchor = selection?.anchorNode ?? null;
  const element = anchor instanceof Element ? anchor : anchor?.parentElement;
  const cell = element?.closest('th, td');
  const block = cell?.closest<HTMLElement>('.cm-table-block');
  if (!(cell instanceof HTMLTableCellElement) || block == null || !view.contentDOM.contains(block)) return null;
  if (!cell.isContentEditable || selection?.focusNode == null || !cell.contains(selection.focusNode)) return null;
  return { block, cell };
}

function hideToolbar() {
  shown?.element.remove();
  shown = null;
}
