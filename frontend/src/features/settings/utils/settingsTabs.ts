import type { SettingsTab } from '../types.ts';

export const SETTINGS_TABS: readonly { id: SettingsTab; title: string }[] = [
  { id: 'general', title: 'General' },
  { id: 'appearance', title: 'Appearance' },
  { id: 'archive', title: 'Archive' },
  { id: 'io', title: 'Import & Export' },
];

const MILLIS_PER_DAY = 24 * 60 * 60 * 1000;

/** Whole days left before an archived item is removed for good, never below 0. */
export function daysUntilRemoved(archivedAt: number, keepDays: number, now: number): number {
  const removeAt = archivedAt + keepDays * MILLIS_PER_DAY;
  const daysLeft = Math.ceil((removeAt - now) / MILLIS_PER_DAY);
  return Math.max(0, daysLeft);
}
