import { useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { noteTitle } from '../../shared/vault/index.ts';
import { isUntitled } from '../logic/pageHeader.ts';
import { PageIcon } from './PageIcon.tsx';

interface NoteHeaderProps {
  readonly path: string;
  readonly icon: string | null;
  readonly onIconChange: (icon: string | null) => void;
  readonly onRename: (newName: string) => void;
  /** Enter in the title moves on to the note's text. */
  readonly onTitleDone: () => void;
}

/** The page icon and title, like a Notion page. Editing the title renames the file. */
export function NoteHeader({ path, icon, onIconChange, onRename, onTitleDone }: NoteHeaderProps) {
  const title = noteTitle(path);
  // "Untitled" is the app's name, not the user's: show it as a placeholder instead.
  const shownTitle = isUntitled(title) ? '' : title;
  const [draft, setDraft] = useState(shownTitle);

  function commitRename(event?: SyntheticEvent) {
    event?.preventDefault();
    const newName = draft.trim();
    if (newName === '' || newName === title) {
      setDraft(shownTitle);
      return;
    }
    onRename(newName);
  }

  function onTitleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setDraft(shownTitle);
      event.currentTarget.blur();
    }
  }

  return (
    <header className="flex flex-col gap-2 pt-10 pb-4">
      <PageIcon icon={icon} onChange={onIconChange} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          // Leaving the title renames on blur, so the rename runs once.
          onTitleDone();
        }}
      >
        <input
          className="w-full p-0 border-0 bg-transparent text-ink font-sans text-display font-semibold tracking-tight placeholder:text-ink-faint focus-visible:outline-none"
          aria-label="Note title"
          placeholder="Untitled"
          // A new note starts here, so you can name it straight away.
          autoFocus={shownTitle === ''}
          value={draft}
          onChange={(event) => { setDraft(event.target.value); }}
          onBlur={() => { commitRename(); }}
          onKeyDown={onTitleKeyDown}
        />
      </form>
    </header>
  );
}
