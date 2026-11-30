/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TableShape } from '../../../src/editor/logic/tableCells.ts';
import { DEFAULT_OPTIONS } from '../../../src/editor/logic/tableMeta.ts';
import {
  alignColumn,
  alignTable,
  deleteColumn,
  deleteRow,
  insertColumn,
  insertRow,
  makeSelectColumn,
  resetSizes,
  snapSize,
  tableAlign,
} from '../../../src/editor/logic/tableShape.ts';

const wide = { width: 100, align: 'center', options: null } as const;
const plain = { width: 0, align: 'none', options: null } as const;
const table: TableShape = { rows: [['A', 'B'], ['1', '2']], columns: [wide, plain], heights: [0, 40], fontSizes: [['normal', 'large'], ['normal', 'normal']], options: DEFAULT_OPTIONS };

test('a new row keeps the heights lined up and never goes above the header', () => {
  assert.deepEqual(insertRow(table, 1).rows, [['A', 'B'], ['', ''], ['1', '2']]);
  assert.deepEqual(insertRow(table, 1).heights, [0, 0, 40]);
  assert.deepEqual(insertRow(table, 0).rows[0], ['A', 'B']);
});

test('a new column is lined up like its neighbour, and font sizes move with their cells', () => {
  const next = insertColumn(table, 1);
  assert.deepEqual(next.fontSizes, [['normal', 'normal', 'large'], ['normal', 'normal', 'normal']]);
  assert.deepEqual(next.rows, [['A', '', 'B'], ['1', '', '2']]);
  assert.deepEqual(next.columns[1], { width: 0, align: 'center', options: null });
});

test('the header row and the last column stay', () => {
  assert.deepEqual(deleteRow(table, 0), table);
  assert.deepEqual(deleteRow(table, 1).rows, [['A', 'B']]);
  const narrow = deleteColumn(table, 0);
  assert.deepEqual(narrow.rows, [['B'], ['2']]);
  assert.deepEqual(deleteColumn(narrow, 0), narrow);
});

test('aligning sets every column, and a mixed table has no one alignment', () => {
  assert.equal(tableAlign(table), null);
  assert.equal(tableAlign(alignTable(table, 'right')), 'right');
});

test('a select column starts with an option for each value in it', () => {
  const statuses = { ...table, rows: [['Task', 'Status'], ['a', 'Doing'], ['b', 'Done'], ['c', 'Doing']] };
  const options = makeSelectColumn(statuses, 1).columns[1]?.options?.map((option) => option.name);
  assert.deepEqual(options, ['Doing', 'Done']);
});

test('reset sizes lets everything fit its text', () => {
  const reset = resetSizes(table);
  assert.deepEqual(reset.columns.map((column) => column.width), [0, 0]);
  assert.deepEqual(reset.heights, [0, 0]);
});

test('a drag snaps to the nearest other size within reach', () => {
  assert.equal(snapSize(118, [120, 200], 6), 120);
  assert.equal(snapSize(150, [120, 200], 6), 150);
  assert.equal(snapSize(124, [120, 127], 6), 127);
});

test('aligning one column leaves the others as they were', () => {
  const next = alignColumn(table, 1, 'right');
  assert.deepEqual(next.columns.map((column) => column.align), ['center', 'right']);
  assert.equal(tableAlign(next), null);
});
