/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { blockMark, hiddenLine, hiddenSyntax } from '../../../src/editor/extensions/hiddenSyntax.ts';

function stateOf(doc: string, cursor = 0): EditorState {
  return EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: [markdown({ base: markdownLanguage }), hiddenSyntax],
  });
}

function markOnLine(doc: string, lineNumber: number) {
  const state = stateOf(doc);
  return blockMark(state, state.doc.line(lineNumber));
}

test('heading, quote, bullet and task marks are found with their space', () => {
  assert.deepEqual(markOnLine('## Title', 1), { kind: 'heading', from: 0, to: 3, level: 2 });
  assert.deepEqual(markOnLine('> said', 1), { kind: 'quote', from: 0, to: 2 });
  assert.deepEqual(markOnLine('- item', 1), { kind: 'bullet', from: 0, to: 2 });
  assert.deepEqual(markOnLine('- [x] done', 1), { kind: 'task', from: 0, to: 6, markerFrom: 2, checked: true });
});

test('an empty heading from the slash menu is still a heading', () => {
  assert.deepEqual(markOnLine('### ', 1), { kind: 'heading', from: 0, to: 4, level: 3 });
});

test('a lone # without a space stays visible, and so do numbered lists', () => {
  assert.equal(markOnLine('#', 1), null);
  assert.equal(markOnLine('1. first', 1), null);
  assert.equal(markOnLine('plain text', 1), null);
});

test('a # inside a code block is code, not a heading', () => {
  assert.equal(markOnLine('```\n# comment\n```', 2), null);
});

test('fences and rules are hidden lines', () => {
  const state = stateOf('```js\nvar x\n```\n\n---\n');
  assert.equal(hiddenLine(state, state.doc.line(1)), 'open-fence');
  assert.equal(hiddenLine(state, state.doc.line(2)), null);
  assert.equal(hiddenLine(state, state.doc.line(3)), 'close-fence');
  assert.equal(hiddenLine(state, state.doc.line(5)), 'rule');
});

test('a cursor at the start of a heading moves past its hidden mark', () => {
  const state = stateOf('Intro\n## Title', 0).update({ selection: EditorSelection.cursor(6) }).state;
  assert.equal(state.selection.main.head, 9);
});

test('arrowing down out of a code block skips its closing fence', () => {
  const doc = '```\ncode\n```\nafter';
  const lastCodeLineEnd = 8;
  const closingFenceStart = 9;
  const state = stateOf(doc, lastCodeLineEnd).update({ selection: EditorSelection.cursor(closingFenceStart) }).state;
  assert.equal(state.selection.main.head, doc.indexOf('after'));
});

test('arrowing up into a code block lands on its last code line', () => {
  const doc = '```\ncode\n```\nafter';
  const state = stateOf(doc, doc.indexOf('after')).update({ selection: EditorSelection.cursor(9) }).state;
  assert.equal(state.selection.main.head, 8);
});
