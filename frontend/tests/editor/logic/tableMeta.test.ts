/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_OPTIONS, isMetaLine, metaLine, parseMetaLine, type TableMeta } from '../../../src/editor/logic/tableMeta.ts';

const plain: TableMeta = { widths: [0], heights: [0], selects: [null], fontSizes: [['normal']], options: DEFAULT_OPTIONS };

test('only the table comment counts as its comment line', () => {
  assert.equal(isMetaLine('<!-- table {"cols":[120]} -->'), true);
  assert.equal(isMetaLine('<!-- a note to myself -->'), false);
});

test('lists are padded or cut to the table shape, and bad data is left out', () => {
  const meta = parseMetaLine('<!-- table {"cols":[120],"rows":[0,40,50],"color":"neon","select":[[{"name":""}]]} -->', 2, 2);
  assert.deepEqual(meta.widths, [120, 0]);
  assert.deepEqual(meta.heights, [0, 40]);
  assert.deepEqual(meta.selects, [[], null]);
  assert.deepEqual(meta.options, DEFAULT_OPTIONS);
  assert.deepEqual(parseMetaLine('<!-- table {not json} -->', 1, 1), plain);
});

test('the line holds only what differs from the defaults', () => {
  assert.equal(metaLine(plain), null);
  assert.equal(metaLine({ ...plain, options: { ...DEFAULT_OPTIONS, color: 'sage' } }), '<!-- table {"color":"sage"} -->');
  const settings = { ...DEFAULT_OPTIONS, title: 'Plan', showTitle: false, valign: 'middle' } as const;
  const line = metaLine({ ...plain, options: settings });
  assert.equal(line, '<!-- table {"title":"Plan","hideTitle":true,"valign":"middle"} -->');
  assert.deepEqual(parseMetaLine(line, 1, 1).options, settings);
});

test('a name can never close the comment', () => {
  const line = metaLine({ ...plain, selects: [[{ name: 'a-->b', color: 'rust' }]], options: { ...DEFAULT_OPTIONS, title: 'x-->y' } }) ?? '';
  assert.equal(line.includes('-->b') || line.includes('-->y'), false);
  const meta = parseMetaLine(line, 1, 1);
  assert.deepEqual(meta.selects, [[{ name: 'a-->b', color: 'rust' }]]);
  assert.equal(meta.options.title, 'x-->y');
});

test('only cells that are not normal size are written', () => {
  const line = metaLine({ ...plain, widths: [0, 0], selects: [null, null], fontSizes: [['normal', 'large'], ['small', 'normal']] });
  assert.equal(line, '<!-- table {"fontSizes":[[0,1,"large"],[1,0,"small"]]} -->');
  assert.deepEqual(parseMetaLine(line, 2, 2).fontSizes, [['normal', 'large'], ['small', 'normal']]);
});
