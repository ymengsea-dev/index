/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CompletionContext } from '@codemirror/autocomplete';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { slashCompletions, slashInsertion } from '../../../src/editor/extensions/slashCompletions.ts';
import { SLASH_ITEMS } from '../../../src/editor/logic/slashItems.ts';

function labelsAfterTyping(doc: string): string[] | null {
  const state = EditorState.create({ doc });
  const result = slashCompletions(new CompletionContext(state, doc.length, false));
  if (result === null) return null;
  // The menu must not rely on CodeMirror's filter: it would match "/" against the labels.
  assert.equal(result.filter, false);
  return result.options.map((option) => option.label);
}

test('a lone slash offers every block', () => {
  const labels = labelsAfterTyping('/');
  assert.ok(labels !== null);
  assert.ok(labels.includes('Text'));
  assert.ok(labels.includes('Heading 1'));
  assert.ok(labels.includes('Divider'));
});

test('typing after the slash narrows the list', () => {
  assert.deepEqual(labelsAfterTyping('/head'), ['Heading 1', 'Heading 2', 'Heading 3']);
  assert.deepEqual(labelsAfterTyping('Some text /LIST'), ['Bulleted list', 'Numbered list']);
});

test('a slash inside a word opens nothing', () => {
  assert.equal(labelsAfterTyping('and/or'), null);
});

function insertAtSlash(doc: string, label: string): string {
  const state = EditorState.create({ doc, extensions: markdown() });
  const item = SLASH_ITEMS.find((entry) => entry.label === label);
  assert.ok(item !== undefined);
  const from = doc.lastIndexOf('/');
  const { insert } = slashInsertion(state, item, from, doc.length);
  return doc.slice(0, from) + insert;
}

test('a list under a paragraph gets an empty line, so the paragraph stays plain text', () => {
  // Without it, `Hello\n- ` makes "Hello" a heading.
  assert.equal(insertAtSlash('Hello\n/bul', 'Bulleted list'), 'Hello\n\n- ');
  assert.equal(insertAtSlash('Hello\n/num', 'Numbered list'), 'Hello\n\n1. ');
  assert.equal(insertAtSlash('Hello /bul', 'Bulleted list'), 'Hello \n\n- ');
});

test('a list under a list item or an empty line stays tight', () => {
  assert.equal(insertAtSlash('- one\n/bul', 'Bulleted list'), '- one\n- ');
  assert.equal(insertAtSlash('Hello\n\n/bul', 'Bulleted list'), 'Hello\n\n- ');
  assert.equal(insertAtSlash('# Title\n/bul', 'Bulleted list'), '# Title\n- ');
});
