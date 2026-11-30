/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hasMark, parseRuns, runsMarkdown, runsText, toggleMark, type Mark, type Run } from '../../../src/editor/logic/inlineMarks.ts';

const run = (text: string, ...marks: Mark[]): Run => ({ text, marks: new Set(marks) });

test('marks are read from part of a cell', () => {
  assert.deepEqual(parseRuns('Fix **login** now'), [run('Fix '), run('login', 'bold'), run(' now')]);
  assert.deepEqual(parseRuns('==hot== and ~~old~~'), [run('hot', 'highlight'), run(' and '), run('old', 'strike')]);
  assert.deepEqual(parseRuns('***both***'), [run('both', 'bold', 'italic')]);
  assert.deepEqual(parseRuns('*a **b** c*'), [run('a ', 'italic'), run('b', 'italic', 'bold'), run(' c', 'italic')]);
});

test('markers without a partner stay as text', () => {
  assert.deepEqual(parseRuns('2 * 3 = 6'), [run('2 * 3 = 6')]);
  assert.deepEqual(parseRuns('** not bold**'), [run('** not bold**')]);
});

test('cells read and write back unchanged', () => {
  for (const markdown of ['Fix **login** now', '***both***', '**~~==all==~~**', '*a **b** c*', 'plain']) {
    assert.equal(runsMarkdown(parseRuns(markdown)), markdown);
  }
});

test('toggling marks only the selected characters', () => {
  const runs = parseRuns('Fix login now');
  const bold = toggleMark(runs, 4, 9, 'bold');
  assert.equal(runsMarkdown(bold), 'Fix **login** now');
  assert.equal(hasMark(bold, 4, 9, 'bold'), true);
  assert.equal(runsMarkdown(toggleMark(bold, 4, 9, 'bold')), 'Fix login now');
  assert.equal(runsText(bold), 'Fix login now');
});

test('a selection partly marked gets the mark on all of it, and spaces stay outside markers', () => {
  const runs = parseRuns('**Fix** login');
  assert.equal(runsMarkdown(toggleMark(runs, 0, 9, 'bold')), '**Fix login**');
  assert.equal(runsMarkdown(toggleMark(parseRuns('a b c'), 1, 4, 'highlight')), 'a ==b== c');
});
