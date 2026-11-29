/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ViewData, ViewRow } from '../../../src/shared/ipc/index.ts';
import { databaseFile, withRowProperty } from '../../../src/views/logic/viewTarget.ts';

test('a database file sits in the note folder, or beside a loose note', () => {
  assert.equal(databaseFile('Projects/Plan/main.md', 'Board'), 'Projects/Plan/Board/database.json');
  assert.equal(databaseFile('Projects/Plan.md', 'Board 2'), 'Projects/Board 2/database.json');
  assert.equal(databaseFile('Plan.md', 'List'), 'List/database.json');
});

test('a property change touches only the row with the same key', () => {
  const row = (key: string): ViewRow => ({ key, path: 'Plan/Board/database.json', title: key, hash: 'h', properties: {} });
  const data = {
    content: { type: 'list', groups: [{ value: '', rows: [row('a'), row('b')] }] },
  } as unknown as ViewData;

  const changed = withRowProperty(data, row('b'), 'status', { type: 'text', value: 'Done' });

  const groups = changed.content.type === 'list' ? changed.content.groups : [];
  const [first, second] = groups[0]?.rows ?? [];
  assert.deepEqual(first?.properties, {});
  assert.deepEqual(second?.properties, { status: { type: 'text', value: 'Done' } });
});
