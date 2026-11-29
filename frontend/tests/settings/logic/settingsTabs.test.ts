/// <reference types="node" />
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { daysUntilRemoved } from '../../../src/settings/logic/settingsTabs.ts';

const DAY = 24 * 60 * 60 * 1000;

test('an item archived today has the full period left', () => {
  assert.equal(daysUntilRemoved(1_000, 30, 1_000), 30);
});

test('part of a day counts as a whole day left', () => {
  assert.equal(daysUntilRemoved(0, 30, 29 * DAY + 1), 1);
});

test('an item past its period has 0 days left', () => {
  assert.equal(daysUntilRemoved(0, 30, 31 * DAY), 0);
});
