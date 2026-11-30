import type { ColumnAlign, TableColumn, TableShape } from './tableCells.ts';
import { nextColor, type CellSize, type SelectOption, type TableOptions } from './tableMeta.ts';

// Adding or removing a row or column keeps the sizes and settings lined up with the cells.

/** Adds an empty row at `index` (1 is the first body row; the header stays first). */
export function insertRow(table: TableShape, index: number): TableShape {
  const at = Math.max(1, Math.min(index, table.rows.length));
  return {
    ...table,
    rows: inserted(table.rows, at, Array<string>(table.columns.length).fill('')),
    heights: inserted(table.heights, at, 0),
    fontSizes: inserted(table.fontSizes, at, Array<CellSize>(table.columns.length).fill('normal')),
  };
}

/** Adds an empty text column at `index`, lined up like its neighbour. */
export function insertColumn(table: TableShape, index: number): TableShape {
  const at = Math.max(0, Math.min(index, table.columns.length));
  const neighbour = table.columns[at - 1] ?? table.columns[at];
  const column: TableColumn = { width: 0, align: neighbour?.align ?? 'none', options: null };
  return {
    ...table,
    rows: table.rows.map((cells) => inserted(cells, at, '')),
    columns: inserted(table.columns, at, column),
    fontSizes: table.fontSizes.map((sizes) => inserted(sizes, at, 'normal')),
  };
}

/** Removes a body row; the header row can't be removed. */
export function deleteRow(table: TableShape, index: number): TableShape {
  if (index < 1 || index >= table.rows.length) return table;
  return { ...table, rows: removed(table.rows, index), heights: removed(table.heights, index), fontSizes: removed(table.fontSizes, index) };
}

/** Removes a column, keeping at least one. */
export function deleteColumn(table: TableShape, index: number): TableShape {
  if (table.columns.length <= 1 || index < 0 || index >= table.columns.length) return table;
  return {
    ...table,
    rows: table.rows.map((cells) => removed(cells, index)),
    columns: removed(table.columns, index),
    fontSizes: table.fontSizes.map((sizes) => removed(sizes, index)),
  };
}

/** Lines up every column the same way. */
export function alignTable(table: TableShape, align: ColumnAlign): TableShape {
  return { ...table, columns: table.columns.map((column) => ({ ...column, align })) };
}

/** Aligns one column's text; Markdown keeps it in the `| :-: |` line. */
export function alignColumn(table: TableShape, index: number, align: ColumnAlign): TableShape {
  return { ...table, columns: table.columns.map((column, at) => (at === index ? { ...column, align } : column)) };
}

/** Sets one cell's text size. */
export function withFontSize(table: TableShape, row: number, column: number, size: CellSize): TableShape {
  const fontSizes = table.fontSizes.map((sizes) => [...sizes]);
  const sizes = fontSizes[row];
  if (sizes !== undefined && column < sizes.length) sizes[column] = size;
  return { ...table, fontSizes };
}

/** Changes table-wide settings: colour, position or name. */
export function withTableOptions(table: TableShape, change: Partial<TableOptions>): TableShape {
  return { ...table, options: { ...table.options, ...change } };
}

/** The table's alignment when every column shares one, else null. */
export function tableAlign(table: TableShape): ColumnAlign | null {
  const first = table.columns[0]?.align ?? 'none';
  return table.columns.every((column) => column.align === first) ? first : null;
}

/** Makes a column a select column, with an option for each value already in it. */
export function makeSelectColumn(table: TableShape, index: number): TableShape {
  const options: SelectOption[] = [];
  for (const cells of table.rows.slice(1)) {
    const value = cells[index]?.trim() ?? '';
    if (value !== '' && !options.some((option) => option.name === value)) {
      options.push({ name: value, color: nextColor(options) });
    }
  }
  return withOptions(table, index, options);
}

/** Makes a column plain text again; the cells keep their values. */
export function makeTextColumn(table: TableShape, index: number): TableShape {
  return withOptions(table, index, null);
}

export function withOptions(table: TableShape, index: number, options: SelectOption[] | null): TableShape {
  return { ...table, columns: table.columns.map((column, at) => (at === index ? { ...column, options } : column)) };
}

/** Sets one cell's text. */
export function withCell(table: TableShape, row: number, column: number, text: string): TableShape {
  const rows = table.rows.map((cells) => [...cells]);
  const cells = rows[row];
  if (cells !== undefined && column < cells.length) cells[column] = text;
  return { ...table, rows };
}

/** Every column and row back to fitting its text. */
export function resetSizes(table: TableShape): TableShape {
  return {
    ...table,
    columns: table.columns.map((column) => ({ ...column, width: 0 })),
    heights: table.heights.map(() => 0),
  };
}

export function hasSizes(table: TableShape): boolean {
  const sizes = [...table.columns.map((column) => column.width), ...table.heights];
  return sizes.some((size) => size > 0);
}

/** The closest of `targets` within `distance` of `size`, or `size` itself when none is that close. */
export function snapSize(size: number, targets: readonly number[], distance: number): number {
  let best = size;
  let bestGap = distance;
  for (const target of targets) {
    const gap = Math.abs(target - size);
    if (gap <= bestGap) {
      best = target;
      bestGap = gap;
    }
  }
  return best;
}

function inserted<T>(list: readonly T[], index: number, item: T): T[] {
  return [...list.slice(0, index), item, ...list.slice(index)];
}

function removed<T>(list: readonly T[], index: number): T[] {
  return [...list.slice(0, index), ...list.slice(index + 1)];
}
