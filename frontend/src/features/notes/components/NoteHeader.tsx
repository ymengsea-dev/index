import { useRef, useState, type KeyboardEvent, type SyntheticEvent } from 'react';
import { noteTitle } from '../../../shared/utils/names.ts';
import { isUntitled } from '../utils/pageHeader.ts';
import { PageIcon } from './PageIcon.tsx';
import type { NoteHeaderProps } from '../types.ts';

/** The page icon and title, like a Notion page. Editing the title renames the file. */
export function NoteHeader({ path, icon, onIconChange, onRename, onTitleDone }: NoteHeaderProps) {
  const title = noteTitle(path);
  // "Untitled" is the app's name, not the user's: show it as a placeholder instead.
  const shownTitle = isUntitled(title) ? '' : title;
  const [draft, setDraft] = useState(shownTitle);
  // The name already sent: the title can lose focus twice (Enter, then a window switch)
  // before the rename lands, and a second request would find its own new name taken.
  const requested = useRef<string | null>(null);

  function commitRename(event?: SyntheticEvent) {
    event?.preventDefault();
    const newName = draft.trim();
    if (newName === '' || newName === title) {
      setDraft(shownTitle);
      return;
    }
    if (newName === requested.current) return;
    requested.current = newName;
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
      {icon !== undefined && <PageIcon icon={icon} onChange={onIconChange} />}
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
          onChange={(event) => {
            requested.current = null;
            setDraft(event.target.value);
          }}
          onBlur={() => { commitRename(); }}
          onKeyDown={onTitleKeyDown}
        />
      </form>
    </header>
  );
}
