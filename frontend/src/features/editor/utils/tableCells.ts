import { isMetaLine, metaLine, parseMetaLine } from './tableMeta.ts';
import type { ColumnAlign, TableText } from '../types.ts';

/** Splits `| a | b |` into its cells. An escaped `\|` stays in the cell as `|`. */
export function tableCells(row: string): string[] {
  const trimmed = row.trim().replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.trim().replaceAll('\\|', '|'));
}

/** Reads the table's lines, with its comment line when there is one. Every row gets as many cells as the header. */
export function parseTable(source: string): TableText {
  const lines = source.split('\n');
  const metaText = isMetaLine(lines[0] ?? '') ? (lines.shift() ?? '') : '';
  const [header = '', delimiter = '', ...body] = lines;
  const headerCells = tableCells(header);
  const width = headerCells.length;
  const rows = [headerCells, ...body.map((line) => fitWidth(tableCells(line), width))];
  const meta = parseMetaLine(metaText, width, rows.length);
  const aligns = delimiterAligns(delimiter);
  const columns = headerCells.map((_, index) => ({
    width: meta.widths[index] ?? 0,
    align: aligns[index] ?? 'none',
    options: meta.selects[index] ?? null,
  }));
  return { rows, delimiter, columns, heights: meta.heights, fontSizes: meta.fontSizes, options: meta.options };
}

/** Writes the table back as Markdown, one line per row, under its comment line when it needs one. */
export function tableMarkdown(table: TableText): string {
  const aligns = table.columns.map((column) => column.align);
  const sameAligns = delimiterAligns(table.delimiter).join() === aligns.join();
  const delimiter = sameAligns ? table.delimiter : rowLine(aligns.map(delimiterCell));
  const [header = [], ...body] = table.rows.map((cells) => rowLine(cells.map(escapeCell)));
  const meta = metaLine({
    widths: table.columns.map((column) => column.width),
    heights: table.heights,
    fontSizes: table.fontSizes,
    options: table.options,
    selects: table.columns.map((column) => column.options),
  });
  const lines = [header, delimiter, ...body];
  return (meta === null ? lines : [meta, ...lines]).join('\n');
}

/**
 * The cell at `offset` in line `lineIndex` of a table, so a cursor placed in the
 * table's text lands in the matching cell. The `| --- |` line maps to the header.
 */
export function cellAt(lineText: string, lineIndex: number, offset: number): { row: number; column: number } {
  const row = lineIndex <= 1 ? 0 : lineIndex - 1;
  const before = lineText.slice(0, offset);
  const pipes = before.match(/(?<!\\)\|/g)?.length ?? 0;
  const startsWithPipe = lineText.trimStart().startsWith('|');
  const column = Math.max(0, startsWithPipe ? pipes - 1 : pipes);
  return { row, column };
}

function delimiterAligns(delimiter: string): ColumnAlign[] {
  if (delimiter.trim() === '') return [];
  return tableCells(delimiter).map((cell) => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return left ? 'left' : 'none';
  });
}

function delimiterCell(align: ColumnAlign): string {
  const cells: Record<ColumnAlign, string> = { none: '---', left: ':--', center: ':-:', right: '--:' };
  return cells[align];
}

function rowLine(cells: readonly string[]): string {
  return `| ${cells.join(' | ')} |`;
}

function escapeCell(text: string): string {
  // A cell is one line, and a bare pipe would end it.
  return text.replaceAll('\n', ' ').replaceAll('|', '\\|');
}

function fitWidth(cells: string[], width: number): string[] {
  const fitted = cells.slice(0, width);
  while (fitted.length < width) fitted.push('');
  return fitted;
}
