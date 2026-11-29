/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canDropInto } from '../../../src/shell/logic/treeDrop.ts';

test('a note drops into another folder or the root, not where it already is', () => {
  assert.equal(canDropInto({ root: 'Plan', location: null }, 'Work'), true);
  assert.equal(canDropInto({ root: 'Work/Plan', location: 'Work' }, null), true);
  assert.equal(canDropInto({ root: 'Work/Plan', location: 'Work' }, 'Work'), false);
  assert.equal(canDropInto({ root: 'Plan', location: null }, null), false);
});

test('a folder never drops into itself or a folder inside it', () => {
  const work = { root: 'Work', location: null };
  assert.equal(canDropInto(work, 'Work'), false);
  assert.equal(canDropInto(work, 'Work/Ideas'), false);
  assert.equal(canDropInto({ root: 'Work/Ideas', location: 'Work' }, 'Home'), true);
  // "Workshop" only starts with the same letters.
  assert.equal(canDropInto(work, 'Workshop'), true);
});
