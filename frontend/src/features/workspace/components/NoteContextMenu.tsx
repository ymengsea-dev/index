import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, styles, type IconName } from '../../../shared/components/ui/index.ts';

/** Where the user right-clicked, and on which note or folder. */
export interface NoteMenuTarget {
  readonly path: string;
  readonly kind: 'note' | 'folder';
  readonly x: number;
  readonly y: number;
}

/** What the menu can do to a note; the shell owns tabs, favorites and the archive question. */
export interface NoteMenuActions {
  readonly isFavorite: (path: string) => boolean;
  readonly toggleFavorite: (path: string) => void;
  readonly openInNewTab: (path: string) => void;
  readonly askToArchive: (path: string) => void;
  readonly askToDelete: (path: string) => void;
  readonly exportMarkdown: (path: string) => void;
  readonly revealInFinder: (path: string) => void;
  readonly newNoteIn: (folder: string) => void;
  readonly newFolderIn: (folder: string) => void;
}

interface NoteContextMenuProps {
  readonly target: NoteMenuTarget;
  readonly actions: NoteMenuActions;
  readonly onRename: (path: string) => void;
  readonly onClose: () => void;
}

/** The right-click menu on a note or folder in the sidebar. Closes on Escape, a click outside, or a choice. */
export function NoteContextMenu({ target, actions, onRename, onClose }: NoteContextMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const { path } = target;
  const [position, setPosition] = useState({ left: target.x, top: target.y });

  // Keep the whole menu inside the window, even for a click near its bottom edge.
  useLayoutEffect(() => {
    const box = menu.current?.getBoundingClientRect();
    if (box === undefined) return;
    setPosition({
      left: Math.max(0, Math.min(target.x, window.innerWidth - box.width)),
      top: Math.max(0, Math.min(target.y, window.innerHeight - box.height)),
    });
  }, [target.x, target.y]);

  useEffect(() => {
    menu.current?.querySelector('button')?.focus();
    function onMouseDown(event: MouseEvent) {
      if (!(event.target instanceof Node) || menu.current?.contains(event.target) !== true) onClose();
    }
    window.addEventListener('mousedown', onMouseDown);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('blur', onClose);
    };
  }, [onClose]);

  function choose(action: () => void) {
    onClose();
    action();
  }

  const favoriteLabel = actions.isFavorite(path) ? 'Remove from Favorites' : 'Add to Favorites';
  const isFolder = target.kind === 'folder';
  return (
    <div
      ref={menu}
      className={`fixed z-5 shadow-(--shadow-popover) ${styles.menuPanel}`}
      style={position}
      role="menu"
      aria-label={isFolder ? 'Folder actions' : 'Note actions'}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      {isFolder ? (
        <FolderRows path={path} favoriteLabel={favoriteLabel} actions={actions} choose={choose} onRename={onRename} />
      ) : (
        <NoteRows path={path} favoriteLabel={favoriteLabel} actions={actions} choose={choose} onRename={onRename} />
      )}
    </div>
  );
}

interface RowsProps {
  readonly path: string;
  readonly actions: NoteMenuActions;
  readonly choose: (action: () => void) => void;
  readonly onRename: (path: string) => void;
}

function NoteRows({ path, favoriteLabel, actions, choose, onRename }: RowsProps & { favoriteLabel: string }) {
  return (
    <>
      <MenuRow icon="newTab" label="Open in New Tab" onSelect={() => { choose(() => { actions.openInNewTab(path); }); }} />
      <MenuRow icon="pin" label={favoriteLabel} onSelect={() => { choose(() => { actions.toggleFavorite(path); }); }} />
      <MenuRow icon="pencil" label="Rename" onSelect={() => { choose(() => { onRename(path); }); }} />
      <div role="separator" className="h-px my-1 bg-rule" />
      <MenuRow icon="export" label="Export Markdown…" onSelect={() => { choose(() => { actions.exportMarkdown(path); }); }} />
      <MenuRow icon="folder" label="Reveal in Finder" onSelect={() => { choose(() => { actions.revealInFinder(path); }); }} />
      <div role="separator" className="h-px my-1 bg-rule" />
      <MenuRow icon="archive" label="Archive" onSelect={() => { choose(() => { actions.askToArchive(path); }); }} />
      <MenuRow icon="trash" label="Delete" onSelect={() => { choose(() => { actions.askToDelete(path); }); }} />
    </>
  );
}

function FolderRows({ path, favoriteLabel, actions, choose, onRename }: RowsProps & { favoriteLabel: string }) {
  return (
    <>
      <MenuRow icon="note" label="New Note" onSelect={() => { choose(() => { actions.newNoteIn(path); }); }} />
      <MenuRow icon="newFolder" label="New Folder" onSelect={() => { choose(() => { actions.newFolderIn(path); }); }} />
      <MenuRow icon="pin" label={favoriteLabel} onSelect={() => { choose(() => { actions.toggleFavorite(path); }); }} />
      <MenuRow icon="pencil" label="Rename" onSelect={() => { choose(() => { onRename(path); }); }} />
      <div role="separator" className="h-px my-1 bg-rule" />
      <MenuRow icon="folder" label="Reveal in Finder" onSelect={() => { choose(() => { actions.revealInFinder(path); }); }} />
      <div role="separator" className="h-px my-1 bg-rule" />
      <MenuRow icon="archive" label="Archive Folder" onSelect={() => { choose(() => { actions.askToArchive(path); }); }} />
      <MenuRow icon="trash" label="Delete Folder" onSelect={() => { choose(() => { actions.askToDelete(path); }); }} />
    </>
  );
}

function MenuRow({ icon, label, onSelect }: { icon: IconName; label: string; onSelect: () => void }) {
  return (
    <button type="button" role="menuitem" className={`${styles.menuItem} [&_svg]:text-ink-secondary`} onClick={onSelect}>
      <Icon name={icon} />
      <span>{label}</span>
    </button>
  );
}
