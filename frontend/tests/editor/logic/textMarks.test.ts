/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isWrapped, toggleWrap } from '../../../src/editor/logic/textMarks.ts';

test('wrapping adds markers around the selection and keeps it on the same text', () => {
  assert.deepEqual(toggleWrap('Fix login now', 4, 9, '**'), { text: 'Fix **login** now', from: 6, to: 11 });
  assert.deepEqual(toggleWrap('a b c', 1, 4, '=='), { text: 'a ==b== c', from: 4, to: 5 });
});

test('a selection already inside the marker is unwrapped', () => {
  assert.deepEqual(toggleWrap('Fix **login** now', 6, 11, '**'), { text: 'Fix login now', from: 4, to: 9 });
  assert.deepEqual(toggleWrap('~~old~~', 2, 5, '~~'), { text: 'old', from: 0, to: 3 });
});

test('stars tell bold and italic apart', () => {
  assert.equal(isWrapped('***x***', 3, 4, '**'), true);
  assert.equal(isWrapped('***x***', 3, 4, '*'), true);
  assert.equal(isWrapped('**x**', 2, 3, '*'), false);
  assert.deepEqual(toggleWrap('***x***', 3, 4, '**'), { text: '*x*', from: 1, to: 2 });
});
