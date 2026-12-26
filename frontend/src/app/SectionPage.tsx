import { NoteView } from '../features/notes/components/NoteView.tsx';

import { BooksPage } from '../features/books/components/BooksPage.tsx';
import { SearchPage } from '../features/search/components/SearchPage.tsx';
import { SettingsPage } from '../features/settings/components/SettingsPage.tsx';

import { EmptyState } from '../shared/components/ui/EmptyState.tsx';
import { useVault } from '../shared/state/VaultProvider.tsx';
import { AdoptCard } from '../features/workspace/components/AdoptCard.tsx';
import type { SectionPageProps, NotesPageProps } from './types.ts';

export function SectionPage(props: SectionPageProps) {
  const { section, openPath, actions, noteRef, ioStatus, onOpenNote } = props;
  const { settingsTab, onSettingsTabChange } = props;
  switch (section) {
    case 'notes':
      return (
        <NotesPage openPath={openPath} actions={actions} noteRef={noteRef} onOpenNote={onOpenNote} />
      );
    case 'search':
      return <SearchPage onOpenNote={onOpenNote} />;
    case 'books':
      return <BooksPage />;
    case 'settings':
      return <SettingsPage tab={settingsTab} onTabChange={onSettingsTabChange} ioStatus={ioStatus} />;
  }
}

function NotesPage({ openPath, actions, noteRef, onOpenNote }: NotesPageProps) {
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
    />
  );
}
