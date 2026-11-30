import type { EditorView } from '@codemirror/view';
import type { IconName } from '../../../shared/ui/index.ts';
import type { ColumnAlign, TableShape } from '../../logic/tableCells.ts';
import { TABLE_COLORS, type TableColor, type VerticalAlign } from '../../logic/tableMeta.ts';
import {
  alignColumn,
  alignTable,
  deleteColumn,
  deleteRow,
  hasSizes,
  insertColumn,
  insertRow,
  makeSelectColumn,
  makeTextColumn,
  resetSizes,
  tableAlign,
  withTableOptions,
} from '../../logic/tableShape.ts';
import { openBlockMenu, type Choice, type MenuEntry } from '../blockMenu.ts';
import { deleteTable, findTableBlock, readTable, tableLines, writeTable, type CellPlace } from './tableEdits.ts';

const NO_COLOR = 'none';

/** What a menu works on. The table is found again for each choice, since a change can draw it again. */
interface MenuTarget {
  readonly view: EditorView;
  readonly tableStart: number;
}

/** Opens the table's settings menu: alignment, colour and its name, for the whole table. */
export function openTableMenu(view: EditorView, block: HTMLElement, button: HTMLElement) {
  const target = { view, tableStart: tableLines(view, block).first.from };
  openUnder(button, 'Table', () => withTable(target, (table) => tableEntries(target, table)));
}

/** Opens the menu of one row, from its grip. */
export function openRowMenu(view: EditorView, block: HTMLElement, button: HTMLElement, row: number) {
  const target = { view, tableStart: tableLines(view, block).first.from };
  openUnder(button, 'Row', () => withTable(target, (table) => rowEntries(target, table, row)));
}

/** Opens the menu of one column, from its grip. */
export function openColumnMenu(view: EditorView, block: HTMLElement, button: HTMLElement, column: number) {
  const target = { view, tableStart: tableLines(view, block).first.from };
  openUnder(button, 'Column', () => withTable(target, (table) => columnEntries(target, table, column)));
}

function tableEntries(target: MenuTarget, table: TableShape): MenuEntry[] {
  const entries: MenuEntry[] = [
    {
      kind: 'choices',
      label: 'Text',
      groups: [
        {
          label: 'Align',
          look: 'segments',
          choices: ALIGN_CHOICES,
          current: shownAlign(table),
          pick: (value) => { write(target, alignTable(table, value as ColumnAlign)); },
        },
        {
          label: 'Position',
          look: 'segments',
          choices: VALIGN_CHOICES,
          current: table.options.valign,
          pick: (value) => { write(target, withTableOptions(table, { valign: value as VerticalAlign })); },
        },
      ],
    },
    {
      kind: 'choices',
      label: 'Color',
      groups: [
        {
          label: 'Color',
          look: 'swatches',
          choices: COLOR_CHOICES,
          current: table.options.color ?? NO_COLOR,
          pick: (value) => { write(target, withTableOptions(table, { color: value === NO_COLOR ? null : (value as TableColor) })); },
        },
      ],
    },
    { kind: 'separator' },
    table.options.showTitle
      ? action('Hide table name', 'eyeOff', () => { write(target, withTableOptions(table, { showTitle: false })); })
      : action('Show table name', 'eye', () => { write(target, withTableOptions(table, { showTitle: true })); }),
  ];
  if (hasSizes(table)) entries.push(action('Reset sizes', 'undo', () => { write(target, resetSizes(table)); }));
  entries.push(
    action('Delete table', 'trash', () => {
      const shown = findTableBlock(target.view, target.tableStart);
      if (shown !== null) deleteTable(target.view, shown);
    }),
  );
  return entries;
}

function rowEntries(target: MenuTarget, table: TableShape, row: number): MenuEntry[] {
  const column = 0;
  const entries: MenuEntry[] = [];
  // Nothing goes above the header row, and the header row stays.
  if (row > 0) entries.push(action('Insert row above', 'rowAbove', () => { write(target, insertRow(table, row), { row, column }); }));
  entries.push(action('Insert row below', 'rowBelow', () => { write(target, insertRow(table, row + 1), { row: row + 1, column }); }));
  if (row > 0) {
    entries.push(
      { kind: 'separator' },
      action('Delete row', 'trash', () => { write(target, deleteRow(table, row), { row: row - 1, column }); }),
    );
  }
  return entries;
}

function columnEntries(target: MenuTarget, table: TableShape, column: number): MenuEntry[] {
  const align = table.columns[column]?.align ?? 'none';
  const entries: MenuEntry[] = [
    {
      kind: 'choices',
      label: 'Text',
      groups: [
        {
          label: 'Align',
          look: 'segments',
          choices: ALIGN_CHOICES,
          current: align === 'none' ? 'left' : align,
          pick: (value) => { write(target, alignColumn(table, column, value as ColumnAlign), { row: 0, column }); },
        },
      ],
    },
    { kind: 'separator' },
    action('Insert column left', 'columnLeft', () => { write(target, insertColumn(table, column), { row: 0, column }); }),
    action('Insert column right', 'columnRight', () => { write(target, insertColumn(table, column + 1), { row: 0, column: column + 1 }); }),
    { kind: 'separator' },
    // A select column's cells pick from a list of coloured options (selectPicker.ts).
    (table.columns[column]?.options ?? null) === null
      ? action('Make select column', 'chevronDown', () => { write(target, makeSelectColumn(table, column)); })
      : action('Make text column', 'textBlock', () => { write(target, makeTextColumn(table, column)); }),
  ];
  // The last column stays.
  if (table.columns.length > 1) {
    const focus = { row: 0, column: Math.max(0, column - 1) };
    entries.push(action('Delete column', 'trash', () => { write(target, deleteColumn(table, column), focus); }));
  }
  return entries;
}

const ALIGN_CHOICES: readonly Choice[] = [
  { label: 'Left', value: 'left', icon: 'alignLeft' },
  { label: 'Center', value: 'center', icon: 'alignCenter' },
  { label: 'Right', value: 'right', icon: 'alignRight' },
];

/** A plain `---` column shows left, so Left is the chosen segment. */
function shownAlign(table: TableShape): ColumnAlign | null {
  const align = tableAlign(table);
  return align === 'none' ? 'left' : align;
}

const VALIGN_CHOICES: readonly Choice[] = [
  { label: 'Top', value: 'top', icon: 'alignTop' },
  { label: 'Middle', value: 'middle', icon: 'alignMiddle' },
  { label: 'Bottom', value: 'bottom', icon: 'alignBottom' },
];

const COLOR_CHOICES: readonly Choice[] = [
  { label: 'No color', value: NO_COLOR, swatch: 'transparent' },
  ...TABLE_COLORS.map((color) => ({ label: colorLabel(color), value: color, swatch: `var(--${color})` })),
];

function colorLabel(color: TableColor): string {
  return color.charAt(0).toUpperCase() + color.slice(1);
}

function action(label: string, icon: IconName, run: () => void): MenuEntry {
  return { kind: 'action', label, icon, run };
}

/** Writes a change; each one puts the caret back in a cell, so ⌘Z after it reaches the editor. */
function write(target: MenuTarget, table: TableShape, focus: CellPlace = { row: 0, column: 0 }) {
  const block = findTableBlock(target.view, target.tableStart);
  if (block !== null) writeTable(target.view, block, table, focus);
}

function withTable(target: MenuTarget, build: (table: TableShape) => MenuEntry[]): MenuEntry[] {
  const block = findTableBlock(target.view, target.tableStart);
  return block === null ? [] : build(readTable(target.view, block));
}

function openUnder(button: HTMLElement, label: string, build: () => readonly MenuEntry[]) {
  const box = button.getBoundingClientRect();
  openBlockMenu(box.left, box.bottom, label, build);
}
