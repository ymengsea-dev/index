import type { CommandId } from '../../../shared/state/registry.tsx';
import type { IconName } from '../../../shared/components/ui/index.ts';

export type SectionId = 'notes' | 'search' | 'books' | 'settings';

export interface Section {
  readonly id: SectionId;
  readonly title: string;
  readonly icon: IconName;
  readonly command: CommandId;
}

export const LIBRARY: readonly Section[] = [
  { id: 'books', title: 'Books', icon: 'book', command: 'go.books' },
];

export const SETTINGS: Section = { id: 'settings', title: 'Settings', icon: 'sliders', command: 'app.settings' };
