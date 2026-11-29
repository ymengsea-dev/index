/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { markdown } from '@codemirror/lang-markdown';
import { EditorState } from '@codemirror/state';
import { codeBlockAt } from '../../../src/editor/logic/codeFence.ts';
import { VIEW_FENCE_LABEL, viewFence, viewFolderFromCode } from '../../../src/editor/logic/viewFence.ts';

test('an inserted view block reads back as its folder', () => {
  const doc = `Intro\n\n${viewFence('Board 2')}After`;
  const state = EditorState.create({ doc, extensions: [markdown()] });

  const block = codeBlockAt(state, doc.indexOf('Board 2'));

  assert.equal(block?.label, VIEW_FENCE_LABEL);
  assert.equal(viewFolderFromCode(block.code), 'Board 2');
});

test('only one folder name is read, in any script', () => {
  assert.equal(viewFolderFromCode('  ផែនការ\n'), 'ផែនការ');
  assert.equal(viewFolderFromCode('../settings'), null);
  assert.equal(viewFolderFromCode('a/b'), null);
  assert.equal(viewFolderFromCode('.vault'), null);
  assert.equal(viewFolderFromCode(''), null);
});
