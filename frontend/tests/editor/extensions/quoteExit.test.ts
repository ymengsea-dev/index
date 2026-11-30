/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { EditorSelection, EditorState } from '@codemirror/state';
import { hiddenLine, hiddenSyntax } from '../../../src/editor/extensions/hiddenSyntax.ts';
import { leaveQuote, quoteExit } from '../../../src/editor/extensions/quoteExit.ts';

function stateOf(doc: string, cursor = 0): EditorState {
  return EditorState.create({
    doc,
    selection: EditorSelection.cursor(cursor),
    extensions: [markdown({ base: markdownLanguage }), hiddenSyntax, quoteExit],
  });
}

function afterLeaving(doc: string, cursor: number, emptyLineOnly: boolean): string {
  const state = stateOf(doc, cursor);
  const spec = leaveQuote(state, emptyLineOnly);
  assert.notEqual(spec, null);
  return state.update(spec ?? {}).state.doc.toString();
}

function afterTyping(doc: string, cursor: number, text: string): EditorState {
  const state = stateOf(doc, cursor);
  return state.update({ changes: { from: cursor, insert: text }, userEvent: 'input.type' }).state;
}

test('backspace out of a quote adds a blank line, so new text is not quoted', () => {
  assert.equal(afterLeaving('> said\n> ', 9, false), '> said\n\n');
});

test('enter on an empty quote line leaves the quote', () => {
  assert.equal(afterLeaving('> said\n> ', 9, true), '> said\n\n');
});

test('backspace in the middle of a quote splits it into quote, text, quote', () => {
  const doc = '> one\n> two\n> three';
  assert.equal(afterLeaving(doc, doc.indexOf('two'), false), '> one\n\ntwo\n> three');
});

test("a quote's first line and quote lines with text keep the default keys", () => {
  assert.equal(leaveQuote(stateOf('> said', 2), false), null);
  assert.equal(leaveQuote(stateOf('> one\n> two', 8), true), null);
});

test('typing on the empty line right under a quote starts a normal paragraph', () => {
  const state = afterTyping('> said\n', 7, 'a');
  assert.equal(state.doc.toString(), '> said\n\na');
  assert.equal(state.selection.main.head, state.doc.length);
});

test('typing after a blank line, or inside a quote, is left alone', () => {
  assert.equal(afterTyping('> said\n\n', 8, 'a').doc.toString(), '> said\n\na');
  assert.equal(afterTyping('> said\n> ', 9, 'a').doc.toString(), '> said\n> a');
  assert.equal(afterTyping('plain\n', 6, 'a').doc.toString(), 'plain\na');
});

test('the blank line between a quote and the text below is hidden', () => {
  const state = stateOf('> said\n\nnext\n\nlast');
  assert.equal(hiddenLine(state, state.doc.line(2)), 'quote-gap');
  assert.equal(hiddenLine(state, state.doc.line(4)), null);
});

test('a blank line at the end of the note stays, so the cursor can sit there', () => {
  const state = stateOf('> said\n');
  assert.equal(hiddenLine(state, state.doc.line(2)), null);
});

test('arrowing up from the text under a quote skips the gap', () => {
  const doc = '> said\n\nnext';
  const state = stateOf(doc, doc.indexOf('next')).update({ selection: EditorSelection.cursor(7) }).state;
  assert.equal(state.selection.main.head, 6);
});
