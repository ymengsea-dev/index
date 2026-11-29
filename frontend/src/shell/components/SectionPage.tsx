import type { RefObject } from 'react';
import { NoteView, type NoteViewHandle } from '../../editor/index.ts';
import type { IoStatus } from '../../io/index.ts';
import { BooksPage } from '../../reader/index.ts';
import { SearchPage } from '../../search/index.ts';
import { SettingsPage, type SettingsTab } from '../../settings/index.ts';
import { EmptyState } from '../../shared/ui/index.ts';
import { useVault } from '../../shared/vault/index.ts';
import { ViewPage, type OpenView, type ViewTarget } from '../../views/index.ts';
import { AdoptCard } from './AdoptCard.tsx';
import type { SectionId } from '../logic/sections.ts';
import type { NoteActions } from '../hooks/useNoteActions.ts';

interface SectionPageProps {
  readonly section: SectionId;
  readonly openPath: string | null;
  readonly openView: OpenView;
  readonly actions: NoteActions;
  /** The open note, so app commands such as ⌘↩ can reach it. */
  readonly noteRef: RefObject<NoteViewHandle | null>;
  /** The import or export under way, and how the last one ended. */
  readonly ioStatus: IoStatus;
  readonly settingsTab: SettingsTab;
  readonly onSettingsTabChange: (tab: SettingsTab) => void;
  readonly onOpenNote: (path: string) => void;
  readonly onOpenView: (target: ViewTarget) => void;
}

export function SectionPage(props: SectionPageProps) {
  const { section, openPath, openView, actions, noteRef, ioStatus, onOpenNote, onOpenView } = props;
  const { settingsTab, onSettingsTabChange } = props;
  switch (section) {
    case 'notes':
      return (
        <NotesPage openPath={openPath} actions={actions} noteRef={noteRef} onOpenNote={onOpenNote} onOpenView={onOpenView} />
      );
    case 'search':
      return <SearchPage onOpenNote={onOpenNote} />;
    case 'books':
      return <BooksPage />;
    case 'view':
      return <ViewPage view={openView} onOpenNote={onOpenNote} />;
    case 'settings':
      return <SettingsPage tab={settingsTab} onTabChange={onSettingsTabChange} ioStatus={ioStatus} />;
  }
}

interface NotesPageProps {
  readonly openPath: string | null;
  readonly actions: NoteActions;
  readonly noteRef: RefObject<NoteViewHandle | null>;
  readonly onOpenNote: (path: string) => void;
  readonly onOpenView: (target: ViewTarget) => void;
}

function NotesPage({ openPath, actions, noteRef, onOpenNote, onOpenView }: NotesPageProps) {
  const { info, opening } = useVault();

  if (info === null && opening) return null;
  if (info === null) {
    return (
      <EmptyState title="Your notes, as plain files on your Mac" action="vault.open">
        Open any folder of Markdown files, or an empty one to start fresh. Every note stays a normal .md file, so
        other editors can open it too.
      </EmptyState>
    );
  }
  if (openPath === null) {
    return (
      <div className="flex flex-1 flex-col">
        <AdoptCard />
        <EmptyState title="Pick a note" action="note.new">
          Choose a note in the sidebar to open it here, or start a new one.
        </EmptyState>
      </div>
    );
  }
  // The key gives each note a fresh view, so nothing leaks from the previous note.
  return (
    <NoteView
      key={openPath}
      ref={noteRef}
      path={openPath}
      onRename={(newName) => { void actions.renameNote(openPath, newName); }}
      onMove={(folder) => { void actions.moveNote(openPath, folder); }}
      onOpenNote={onOpenNote}
      onOpenView={onOpenView}
    />
  );
}
