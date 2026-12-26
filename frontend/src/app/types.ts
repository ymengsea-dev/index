import type { SectionId, NoteActions } from '../features/workspace/types.ts';
import type { RefObject } from 'react';
import type { NoteViewHandle } from '../features/notes/types.ts';
import type { IoStatus, SettingsTab } from '../features/settings/types.ts';

export interface SectionPageProps {
  readonly section: SectionId;
  readonly openPath: string | null;
  readonly actions: NoteActions;
  /** The open note, so app commands such as ⌘↩ can reach it. */
  readonly noteRef: RefObject<NoteViewHandle | null>;
  /** The import or export under way, and how the last one ended. */
  readonly ioStatus: IoStatus;
  readonly settingsTab: SettingsTab;
  readonly onSettingsTabChange: (tab: SettingsTab) => void;
  readonly onOpenNote: (path: string) => void;
}

export interface NotesPageProps {
  readonly openPath: string | null;
  readonly actions: NoteActions;
  readonly noteRef: RefObject<NoteViewHandle | null>;
  readonly onOpenNote: (path: string) => void;
}

export interface ToolbarProps {
  readonly sidebarOnLeft: boolean;
}
