/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TreeEntry } from '../../../src/shared/ipc/index.ts';
import {
  closeTab,
  findEntry,
  folderChain,
  openInNewTab,
  openInPlace,
  removePath,
  replacePath,
  togglePath,
  treeWithout,
  withOpenNote,
} from '../../../src/shell/logic/noteLists.ts';

test('the open note always has a tab', () => {
  assert.deepEqual(withOpenNote([], 'a.md'), ['a.md']);
  assert.deepEqual(withOpenNote(['a.md'], 'a.md'), ['a.md']);
  assert.deepEqual(withOpenNote(['a.md'], null), ['a.md']);
});

test('opening in place replaces the current tab or switches to an existing one', () => {
  assert.deepEqual(openInPlace(['a.md', 'b.md'], 'a.md', 'c.md'), ['c.md', 'b.md']);
  assert.deepEqual(openInPlace(['a.md', 'b.md'], 'a.md', 'b.md'), ['a.md', 'b.md']);
  assert.deepEqual(openInPlace([], null, 'a.md'), ['a.md']);
});

test('opening in a new tab adds it once', () => {
  assert.deepEqual(openInNewTab(['a.md'], 'b.md'), ['a.md', 'b.md']);
  assert.deepEqual(openInNewTab(['a.md'], 'a.md'), ['a.md']);
});

test('closing the current tab shows its neighbour', () => {
  assert.deepEqual(closeTab(['a.md', 'b.md', 'c.md'], 'b.md', 'b.md'), { tabs: ['a.md', 'c.md'], open: 'c.md' });
  assert.deepEqual(closeTab(['a.md', 'b.md'], 'b.md', 'b.md'), { tabs: ['a.md'], open: 'a.md' });
  assert.deepEqual(closeTab(['a.md'], 'a.md', 'a.md'), { tabs: [], open: null });
  assert.deepEqual(closeTab(['a.md', 'b.md'], 'a.md', 'b.md'), { tabs: ['b.md'], open: 'b.md' });
});

test('a rename carries the notes inside the note folder along', () => {
  const paths = ['Plan/main.md', 'Plan/Step/main.md', 'Planning.md', 'b.md'];
  assert.deepEqual(replacePath(paths, 'Plan/main.md', 'Goals/main.md'), [
    'Goals/main.md',
    'Goals/Step/main.md',
    'Planning.md',
    'b.md',
  ]);
});

test('an archive removes the note and the notes inside it', () => {
  assert.deepEqual(removePath(['Plan/main.md', 'Plan/Step/main.md', 'b.md'], 'Plan/main.md'), ['b.md']);
});

test('toggling adds at the end or removes', () => {
  assert.deepEqual(togglePath(['a.md'], 'b.md'), ['a.md', 'b.md']);
  assert.deepEqual(togglePath(['a.md', 'b.md'], 'a.md'), ['b.md']);
});

function note(path: string, children: TreeEntry[] = []): TreeEntry {
  return { path, name: path, kind: 'note', children };
}

test('favorites leave the tree, their inner notes stay, and emptied folders go', () => {
  const tree: TreeEntry[] = [
    { path: 'Work', name: 'Work', kind: 'folder', children: [note('Work/a.md')] },
    note('Plan/main.md', [note('Plan/Step/main.md')]),
    note('b.md'),
  ];
  const paths = treeWithout(tree, ['Work/a.md', 'Plan/main.md']).map((entry) => entry.path);
  assert.deepEqual(paths, ['Plan/Step/main.md', 'b.md']);
});

test('an empty folder stays in the tree, so notes can be dragged into it', () => {
  const empty: TreeEntry = { path: 'Ideas', name: 'Ideas', kind: 'folder', children: [] };
  assert.deepEqual(treeWithout([empty], []), [empty]);
});

test('a favorite folder leaves the tree with its notes, and can be found by path', () => {
  const inside: TreeEntry = { path: 'Work/a.md', name: 'a.md', kind: 'note', children: [] };
  const work: TreeEntry = { path: 'Work', name: 'Work', kind: 'folder', children: [inside] };
  const loose: TreeEntry = { path: 'b.md', name: 'b.md', kind: 'note', children: [] };
  assert.deepEqual(treeWithout([work, loose], ['Work']), [loose]);
  assert.equal(findEntry([work, loose], 'Work/a.md'), inside);
  assert.equal(findEntry([work], 'missing.md'), null);
});

test('the folders around a note, outermost first', () => {
  assert.deepEqual(folderChain('A/B/Plan/main.md'), ['A', 'A/B']);
  assert.deepEqual(folderChain('Plan/main.md'), []);
  assert.deepEqual(folderChain('A/loose.md'), ['A']);
});
