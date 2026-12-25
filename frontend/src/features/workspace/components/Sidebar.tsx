import { useState } from 'react';
import { formatShortcut } from '../../../shared/lib/shortcut.ts';
import { useCommand, type CommandId } from '../../../shared/state/registry.tsx';
import type { SidebarSide } from '../../../shared/ipc/index.ts';
import { classNames, Icon, styles, type IconName } from '../../../shared/components/ui/index.ts';
import { noteTitle } from '../../../shared/lib/names.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { DROP_ATTRIBUTE, useTreeDrag, type TreeDragState } from '../hooks/useTreeDrag.ts';
import { findEntry, treeWithout } from '../logic/noteLists.ts';
import { FileTree, openRowMenu, type NoteRowActions } from './FileTree.tsx';
import { IndexStatus } from './IndexStatus.tsx';
import { RenameField } from './RenameField.tsx';
import { NoteContextMenu, type NoteMenuActions, type NoteMenuTarget } from './NoteContextMenu.tsx';
import { LIBRARY, SETTINGS, type Section, type SectionId } from '../logic/sections.ts';

const item =
  'flex items-center gap-2 h-(--control-height) px-2 border-0 rounded-sm bg-transparent text-left hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-medium [&_svg]:text-ink-secondary aria-[current=page]:[&_svg]:text-accent';
const heading = 'mt-3 mx-2 mb-1 first:mt-0 text-ink-secondary text-xs font-semibold';
// The vault's part of the sidebar takes drops into the root, so it fills the space below the tree.
const vaultArea = 'flex flex-col flex-1 rounded-sm data-[drop=true]:bg-hover';
const vaultHeading = 'flex items-center gap-1 mt-3 mb-1 pl-2';
const smallButton =
  'inline-flex items-center justify-center size-6 p-0 border-0 rounded-sm bg-transparent text-ink-secondary hover:bg-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-focus';
const dragGhost =
  'fixed z-5 flex items-center gap-1 px-2 h-(--control-height) rounded-sm bg-surface text-sm shadow-(--shadow-popover) pointer-events-none [&_svg]:text-ink-secondary';

interface SidebarProps {
  readonly current: SectionId;
  readonly openPath: string | null;
  readonly onOpenNote: (path: string) => void;
  /** Notes pinned above the library, in the order they were added. */
  readonly favorites: readonly string[];
  readonly menuActions: NoteMenuActions;
  readonly onRenameNote: (path: string, newName: string) => void;
  /** The folder clicked last, where New Note goes. */
  readonly selectedFolder: string | null;
  readonly onSelectFolder: (path: string) => void;
  /** The note or folder being renamed in place, if any. */
  readonly renamingPath: string | null;
  readonly onRenamingChange: (path: string | null) => void;
  /** A note or folder dragged onto a folder, or onto the vault (null). */
  readonly onMove: (path: string, folder: string | null) => void;
  readonly side: SidebarSide;
  /** The index status line at the bottom (U-3). */
  readonly showStatusBar: boolean;
}

export function Sidebar(props: SidebarProps) {
  const { current, openPath, onOpenNote, favorites, menuActions, onRenameNote, side, showStatusBar } = props;
  const { renamingPath, onRenamingChange, onMove, selectedFolder, onSelectFolder } = props;
  const { info, tree } = useVault();
  const [menuTarget, setMenuTarget] = useState<NoteMenuTarget | null>(null);
  const { dragging, startDrag } = useTreeDrag(onMove);

  const rowActions: NoteRowActions = {
    onOpenNote,
    onNoteMenu: setMenuTarget,
    renamingPath,
    onRenameDone: (path, newName) => {
      onRenamingChange(null);
      if (newName !== null) onRenameNote(path, newName);
    },
  };
  const treeActions: NoteRowActions = { ...rowActions, onDragStart: startDrag, selectedFolder, onSelectFolder };
  const rootDrop = { [DROP_ATTRIBUTE]: '' };

  return (
    <aside
      className={classNames('flex flex-col min-h-0 px-3 pb-3 border-rule bg-sidebar', side === 'left' ? 'border-r' : 'border-l')}
      aria-label="Sidebar"
    >
      <div className="flex-none h-(--toolbar-height)" data-tauri-drag-region />
      <nav className="flex flex-col flex-1 gap-1 min-h-0 overflow-y-auto pt-4" aria-label="Library">
        {favorites.length > 0 && (
          <>
            <p className={heading}>Favorites</p>
            {favorites.map((path) => {
              const entry = findEntry(tree, path);
              if (entry?.kind !== 'folder') {
                return <FavoriteRow key={path} path={path} isOpen={path === openPath && selectedFolder === null} rowActions={rowActions} />;
              }
              // A favorite folder opens in place, with its notes, and still takes drops.
              const folder = { ...entry, children: treeWithout(entry.children, favorites) };
              return <FileTree key={path} entries={[folder]} openPath={openPath} rowActions={treeActions} drag={dragging} label={entry.name} />;
            })}
          </>
        )}
        <p className={heading}>Library</p>
        {LIBRARY.map((section) => (
          <SidebarItem key={section.id} section={section} current={current} />
        ))}
        {info !== null && (
          <div className={vaultArea} data-drop={dragging?.over === null} {...rootDrop}>
            <div className={vaultHeading}>
              <p className="flex-1 m-0 text-ink-secondary text-xs font-semibold truncate">{info.name}</p>
              <CommandButton command="folder.new" icon="newFolder" />
              <CommandButton command="note.new" icon="plus" />
            </div>
            <FileTree entries={treeWithout(tree, favorites)} openPath={openPath} rowActions={treeActions} drag={dragging} />
          </div>
        )}
      </nav>
      <div className="flex flex-col gap-2">
        <hr className={styles.hairline} />
        {showStatusBar && <IndexStatus />}
        <div className="flex items-center justify-end">
          <SettingsButton current={current} />
        </div>
      </div>
      {menuTarget !== null && (
        <NoteContextMenu
          key={`${menuTarget.path} ${String(menuTarget.x)} ${String(menuTarget.y)}`}
          target={menuTarget}
          actions={menuActions}
          onRename={onRenamingChange}
          onClose={() => { setMenuTarget(null); }}
        />
      )}
      {dragging !== null && <DragGhost dragging={dragging} />}
    </aside>
  );
}

/** The dragged note or folder's name, following the pointer. */
function DragGhost({ dragging }: { dragging: TreeDragState }) {
  const isNote = dragging.path.endsWith('.md');
  const offset = 12;
  return (
    <div className={dragGhost} style={{ left: dragging.x + offset, top: dragging.y + offset }} aria-hidden="true">
      <Icon name={isNote ? 'note' : 'folder'} />
      <span>{noteTitle(dragging.path)}</span>
    </div>
  );
}

function CommandButton({ command, icon }: { command: CommandId; icon: IconName }) {
  const { title, shortcut, enabled, run } = useCommand(command);
  const label = shortcut === undefined ? title : `${title} (${formatShortcut(shortcut)})`;
  return (
    <button type="button" className={smallButton} aria-label={title} title={label} disabled={!enabled} onClick={run}>
      <Icon name={icon} />
    </button>
  );
}

/** A favorite note. It shows only here, not in the tree, so the open note is marked once. */
function FavoriteRow({ path, isOpen, rowActions }: { path: string; isOpen: boolean; rowActions: NoteRowActions }) {
  if (rowActions.renamingPath === path) {
    return (
      <div className={item}>
        <Icon name="note" />
        <RenameField initialName={noteTitle(path)} onDone={(newName) => { rowActions.onRenameDone(path, newName); }} />
      </div>
    );
  }
  return (
    <button
      type="button"
      className={item}
      aria-current={isOpen ? 'page' : undefined}
      onClick={() => { rowActions.onOpenNote(path); }}
      onContextMenu={(event) => { openRowMenu(event, path, 'note', rowActions); }}
    >
      <Icon name="note" />
      <span className="truncate">{noteTitle(path)}</span>
    </button>
  );
}

function SidebarItem({ section, current }: { section: Section; current: SectionId }) {
  const { run } = useCommand(section.command);
  const active = section.id === current;
  return (
    <button
      type="button"
      className={item}
      aria-current={active ? 'page' : undefined}
      onClick={run}
    >
      <Icon name={section.icon} />
      <span>{section.title}</span>
    </button>
  );
}

function SettingsButton({ current }: { current: SectionId }) {
  const { title, shortcut, run } = useCommand(SETTINGS.command);
  const label = shortcut === undefined ? title : `${title} (${formatShortcut(shortcut)})`;
  return (
    <button
      type="button"
      className={`${styles.iconButton} aria-[current=page]:bg-selected aria-[current=page]:text-accent`}
      aria-label={title}
      title={label}
      aria-current={current === SETTINGS.id ? 'page' : undefined}
      onClick={run}
    >
      <Icon name={SETTINGS.icon} />
    </button>
  );
}
