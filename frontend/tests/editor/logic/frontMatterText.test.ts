/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFrontMatterValue, setFrontMatterValue, splitFrontMatter } from '../../../src/editor/logic/frontMatterText.ts';

test('front matter and body join back to the same text', () => {
  const text = '---\nkey: 01J\ntags: [a]\n---\n# Hello\n';
  const parts = splitFrontMatter(text);
  assert.equal(parts.frontMatter, '---\nkey: 01J\ntags: [a]\n---\n');
  assert.equal(parts.body, '# Hello\n');
  assert.equal(parts.frontMatter + parts.body, text);
});

test('a note without front matter is all body', () => {
  assert.deepEqual(splitFrontMatter('Just text'), { frontMatter: '', body: 'Just text' });
  assert.deepEqual(splitFrontMatter(''), { frontMatter: '', body: '' });
});

test('a fence that never closes is body, not front matter', () => {
  const text = '---\nnot closed\n';
  assert.deepEqual(splitFrontMatter(text), { frontMatter: '', body: text });
});

test('front matter at the very end of the file has no trailing newline', () => {
  const parts = splitFrontMatter('---\nkey: 01J\n---');
  assert.equal(parts.frontMatter, '---\nkey: 01J\n---');
  assert.equal(parts.body, '');
});

test('reads a value, with or without quotes', () => {
  assert.equal(readFrontMatterValue('---\nicon: 📘\n---\n', 'icon'), '📘');
  assert.equal(readFrontMatterValue('---\nicon: "📘"\n---\n', 'icon'), '📘');
  assert.equal(readFrontMatterValue('---\nkey: 01J\n---\n', 'icon'), null);
  assert.equal(readFrontMatterValue('', 'icon'), null);
});

test('an indented line is not a top-level key', () => {
  assert.equal(readFrontMatterValue('---\nmeta:\n  icon: x\n---\n', 'icon'), null);
});

test('setting a value changes only its own line', () => {
  const before = '---\nkey: 01J\nicon: 📘\ntags: [a]\n---\n';
  assert.equal(setFrontMatterValue(before, 'icon', '🌱'), '---\nkey: 01J\nicon: 🌱\ntags: [a]\n---\n');
});

test('a new value goes last, before the closing fence', () => {
  assert.equal(setFrontMatterValue('---\nkey: 01J\n---\n', 'icon', '🌱'), '---\nkey: 01J\nicon: 🌱\n---\n');
});

test('a note without front matter gets a block with just the value', () => {
  assert.equal(setFrontMatterValue('', 'icon', '🌱'), '---\nicon: 🌱\n---\n');
});

test('removing a value drops its line and keeps the rest', () => {
  assert.equal(setFrontMatterValue('---\nkey: 01J\nicon: 📘\n---\n', 'icon', null), '---\nkey: 01J\n---\n');
  assert.equal(setFrontMatterValue('', 'icon', null), '');
});
