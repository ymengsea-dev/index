/**
 * What a Markdown table can't hold lives in a comment line right above it, as JSON:
 * `<!-- table {"title":"Plan","cols":[160,0],"color":"sage","select":[null,[…]]} -->`.
 * Sizes of 0 fit the text. Other Markdown apps hide the comment.
 */
const META_LINE = /^<!-- table (\{.*\}) -->$/;

/** The app's muted data colours (`app.css`), for the table tint and select tags. */
export const TABLE_COLORS = ['slate', 'rust', 'sage', 'mustard', 'mauve', 'teal', 'peach', 'walnut', 'stone'] as const;
export type TableColor = (typeof TABLE_COLORS)[number];

/** Where text sits in a cell taller than it; `top` is the default. */
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface SelectOption {
  readonly name: string;
  readonly color: TableColor;
}

/** Settings for the whole table. */
export interface TableOptions {
  /** The tint behind the table, or null for none. */
  readonly color: TableColor | null;
  /** Where text sits in every cell, top to bottom. */
  readonly valign: VerticalAlign;
  /** The name over the table, like a board's; empty shows a placeholder. */
  readonly title: string;
  readonly showTitle: boolean;
}

export const DEFAULT_OPTIONS: TableOptions = {
  color: null,
  valign: 'top',
  title: '',
  showTitle: true,
};

/** A cell's text size, set from the selection toolbar; Markdown has none, so it lives here. */
export type CellSize = 'small' | 'normal' | 'large';

export interface TableMeta {
  readonly widths: number[];
  readonly heights: number[];
  /** Per column: the options of a select column, or null for a text column. */
  readonly selects: (SelectOption[] | null)[];
  /** Per row, per column. */
  readonly fontSizes: CellSize[][];
  readonly options: TableOptions;
}

export function isMetaLine(text: string): boolean {
  return META_LINE.test(text.trim());
}

/** Reads the line, each list padded or cut to `columns` and `rows`. Anything it can't read is left out. */
export function parseMetaLine(text: string, columns: number, rows: number): TableMeta {
  const json = readJson(META_LINE.exec(text.trim())?.[1] ?? '{}');
  return {
    widths: fitLength(numbers(json.cols), columns, 0),
    heights: fitLength(numbers(json.rows), rows, 0),
    selects: fitLength(Array.isArray(json.select) ? json.select.map(selectOptions) : [], columns, null),
    fontSizes: readFontSizes(json.fontSizes, columns, rows),
    options: readOptions(json),
  };
}

/** The comment line for this table, or null when everything is the default. */
export function metaLine(meta: TableMeta): string | null {
  const json: Record<string, unknown> = {};
  if (meta.widths.some((width) => width > 0)) json.cols = meta.widths;
  if (meta.heights.some((height) => height > 0)) json.rows = meta.heights;
  const { options } = meta;
  if (options.title !== '') json.title = options.title;
  if (!options.showTitle) json.hideTitle = true;
  if (options.color !== null) json.color = options.color;
  if (options.valign !== 'top') json.valign = options.valign;
  const fontSizes = sizedCells(meta.fontSizes);
  if (fontSizes.length > 0) json.fontSizes = fontSizes;
  if (meta.selects.some((options) => options !== null)) json.select = meta.selects;
  if (Object.keys(json).length === 0) return null;
  // `>` is escaped so an option name can never close the comment.
  return `<!-- table ${JSON.stringify(json).replaceAll('>', '\\u003e')} -->`;
}

/** The next colour for a new option, so options added in a row look different. */
export function nextColor(options: readonly SelectOption[]): TableColor {
  return TABLE_COLORS[options.length % TABLE_COLORS.length] ?? 'stone';
}

// Only what differs from DEFAULT_OPTIONS is written, so each key is a change from it.
function readOptions(json: Record<string, unknown>): TableOptions {
  return {
    color: isColor(json.color) ? json.color : null,
    valign: json.valign === 'middle' || json.valign === 'bottom' ? json.valign : 'top',
    title: typeof json.title === 'string' ? json.title : '',
    showTitle: json.hideTitle !== true,
  };
}

// Font sizes are written as `[row, column, size]` for the cells that aren't normal.
function readFontSizes(value: unknown, columns: number, rows: number): CellSize[][] {
  const sizes = Array.from({ length: rows }, () => Array<CellSize>(columns).fill('normal'));
  if (!Array.isArray(value)) return sizes;
  for (const item of value) {
    if (!Array.isArray(item)) continue;
    const [row, column, size] = item as unknown[];
    const cells = typeof row === 'number' ? sizes[row] : undefined;
    const isSize = size === 'small' || size === 'large';
    if (cells !== undefined && typeof column === 'number' && column < columns && isSize) cells[column] = size;
  }
  return sizes;
}

function sizedCells(sizes: readonly CellSize[][]): [number, number, CellSize][] {
  const sized: [number, number, CellSize][] = [];
  sizes.forEach((cells, row) => {
    cells.forEach((size, column) => {
      if (size !== 'normal') sized.push([row, column, size]);
    });
  });
  return sized;
}

function readJson(text: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function numbers(value: unknown): number[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => (typeof item === 'number' && item > 0 ? Math.round(item) : 0));
}

function selectOptions(value: unknown): SelectOption[] | null {
  if (!Array.isArray(value)) return null;
  const options: SelectOption[] = [];
  for (const item of value) {
    const { name, color } = (item ?? {}) as Record<string, unknown>;
    if (typeof name === 'string' && name !== '') options.push({ name, color: isColor(color) ? color : 'stone' });
  }
  return options;
}

function isColor(value: unknown): value is TableColor {
  return TABLE_COLORS.includes(value as TableColor);
}

function fitLength<T>(values: T[], length: number, empty: T): T[] {
  const fitted = values.slice(0, length);
  while (fitted.length < length) fitted.push(empty);
  return fitted;
}
