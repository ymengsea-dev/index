/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { commentItem, commentTime, parseComment } from '../../../src/editor/logic/cardComments.ts';

test('a comment round-trips through its front matter item', () => {
  const comment = { at: commentTime(new Date(2026, 10, 29, 9, 5)), text: 'Ship · soon' };
  assert.equal(comment.at, '2026-11-29 09:05');
  assert.deepEqual(parseComment(commentItem(comment)), comment);
  assert.deepEqual(parseComment('written by hand'), { at: '', text: 'written by hand' });
});
