/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cellAt, parseTable, tableCells, tableMarkdown, type TableText } from '../../../src/editor/logic/tableCells.ts';
import { DEFAULT_OPTIONS } from '../../../src/editor/logic/tableMeta.ts';

test('table rows split into trimmed cells', () => {
  assert.deepEqual(tableCells('| Name | Status |'), ['Name', 'Status']);
  assert.deepEqual(tableCells('a | b'), ['a', 'b']);
  assert.deepEqual(tableCells('|  |  |'), ['', '']);
});

test('an escaped pipe stays inside its cell', () => {
  assert.deepEqual(tableCells('| a \\| b | c |'), ['a | b', 'c']);
});

test('every row gets as many cells as the header', () => {
  const table = parseTable('| A | B |\n| --- | --- |\n| 1 |\n| 1 | 2 | 3 |');
  assert.deepEqual(table.rows, [['A', 'B'], ['1', ''], ['1', '2']]);
});

test('a table reads and writes back unchanged', () => {
  const source = '| Name | Status |\n| :-- | --: |\n| Fix login | Doing |';
  assert.equal(tableMarkdown(parseTable(source)), source);
});

test('a new column rebuilds the delimiter line and pipes are escaped', () => {
  const plain = { width: 0, align: 'none', options: null } as const;
  const table: TableText = { rows: [['A', ''], ['x|y', '']], delimiter: '| --- |', columns: [plain, plain], heights: [0, 0], fontSizes: [['normal', 'normal'], ['normal', 'normal']], options: DEFAULT_OPTIONS };
  assert.equal(tableMarkdown(table), '| A |  |\n| --- | --- |\n| x\\|y |  |');
});

test('a cursor in the table text maps to its cell', () => {
  assert.deepEqual(cellAt('| a | b |', 0, 1), { row: 0, column: 0 });
  assert.deepEqual(cellAt('| a | b |', 0, 5), { row: 0, column: 1 });
  assert.deepEqual(cellAt('| --- | --- |', 1, 8), { row: 0, column: 1 });
  assert.deepEqual(cellAt('|  |  |', 2, 2), { row: 1, column: 0 });
});

test('a comment line above the table is read and written back', () => {
  const meta = '<!-- table {"cols":[160,0],"rows":[0,72],"color":"sage","select":[null,[{"name":"Done","color":"teal"}]]} -->';
  const source = `${meta}\n| A | B |\n| --- | --- |\n| 1 | Done |`;
  const table = parseTable(source);
  assert.deepEqual(table.columns.map((column) => column.width), [160, 0]);
  assert.deepEqual(table.heights, [0, 72]);
  assert.equal(table.options.color, 'sage');
  assert.deepEqual(table.columns[1]?.options, [{ name: 'Done', color: 'teal' }]);
  assert.deepEqual(table.rows, [['A', 'B'], ['1', 'Done']]);
  assert.equal(tableMarkdown(table), source);
});

test('a table without settings gets no comment line', () => {
  const source = '| A |\n| --- |\n| 1 |';
  assert.equal(tableMarkdown(parseTable(source)), source);
});

test('alignment comes from the delimiter line and is written back there', () => {
  const table = parseTable('| A | B | C |\n| :-- | :-: | --: |');
  assert.deepEqual(table.columns.map((column) => column.align), ['left', 'center', 'right']);
  const centred = { ...table, columns: table.columns.map((column) => ({ ...column, align: 'center' as const })) };
  assert.equal(tableMarkdown(centred), '| A | B | C |\n| :-: | :-: | :-: |');
});
