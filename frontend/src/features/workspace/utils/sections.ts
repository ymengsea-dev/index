import type { Section } from '../types.ts';

export const LIBRARY: readonly Section[] = [
  { id: 'books', title: 'Books', icon: 'book', command: 'go.books' },
];

export const SETTINGS: Section = { id: 'settings', title: 'Settings', icon: 'sliders', command: 'app.settings' };
