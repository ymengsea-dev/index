/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imageMarkdown, relativeLink } from '../../../src/editor/logic/attachmentLink.ts';
import { resolveImagePath } from '../../../src/editor/logic/imagePath.ts';
import { isUntitled } from '../../../src/editor/logic/pageHeader.ts';

test('a note at the root links straight into attachments', () => {
  assert.equal(relativeLink('Note.md', 'attachments/cat.png'), 'attachments/cat.png');
});

test('a note in a folder links up to attachments', () => {
  assert.equal(relativeLink('Projects/Work/Note.md', 'attachments/cat.png'), '../../attachments/cat.png');
});

test('spaces are encoded, and the link resolves back to the file', () => {
  const link = relativeLink('My Notes/Note.md', 'attachments/my cat.png');
  assert.equal(link, '../attachments/my%20cat.png');
  assert.equal(resolveImagePath('My Notes/Note.md', link), 'attachments/my cat.png');
});

test('image Markdown uses the file name as alt text', () => {
  assert.equal(imageMarkdown('Note.md', 'attachments/cat 2.png'), '![cat 2](attachments/cat%202.png)');
});

test('only the names the app makes up count as untitled', () => {
  assert.equal(isUntitled('Untitled'), true);
  assert.equal(isUntitled('Untitled 12'), true);
  assert.equal(isUntitled('Untitled plan'), false);
  assert.equal(isUntitled('Ideas'), false);
});
