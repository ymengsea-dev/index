/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clickedIndent, indentOf } from '../../../src/editor/logic/codeIndent.ts';

test('indent counts leading spaces and tabs', () => {
  assert.equal(indentOf('    x'), 4);
  assert.equal(indentOf('\tx'), 1);
  assert.equal(indentOf('x'), 0);
});

test('a click on a blank line goes where it was clicked, up to one step past its neighbours', () => {
  assert.equal(clickedIndent(2, ['if (a) {', '}']), 2);
  assert.equal(clickedIndent(4, ['  if (b) {', '  }']), 4);
  assert.equal(clickedIndent(30, ['  x']), 4);
  assert.equal(clickedIndent(-1, []), 0);
});
