import { useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react';
import type { TreeEntry } from '../../../shared/ipc/index.ts';
import { classNames, Icon, type IconName } from '../../../shared/components/ui/index.ts';
import { noteRoot, noteTitle } from '../../../shared/lib/names.ts';
import { DROP_ATTRIBUTE } from '../hooks/useTreeDrag.ts';
import { folderChain } from '../logic/noteLists.ts';
import type { NoteMenuTarget } from './NoteContextMenu.tsx';
import { RenameField } from './RenameField.tsx';

const list = 'm-0 p-0 list-none';
const row =
  'flex items-center gap-1 w-full h-(--control-height) pr-2 border-0 rounded-sm bg-transparent text-left hover:bg-hover aria-[current=page]:bg-selected aria-[current=page]:font-medium data-[drop=true]:bg-selected data-[selected=true]:bg-selected data-[dragging=true]:opacity-45 [&_svg]:text-ink-secondary aria-[current=page]:[&_svg]:text-accent';
// The depth drives the indent, so the spacing still comes from tokens.
// One step of room on the left for the chevron of a note that holds other notes.
const rowIndent = 'pl-[calc(var(--space-2)+var(--space-4)+var(--space-4)*var(--depth,0))]';

// The chevron of a note that holds other notes, placed in the indent before its icon.
const chevron =
  'absolute top-0 left-[calc(var(--space-2)+var(--space-4)*var(--depth,0))] inline-flex items-center h-(--control-height) p-0 border-0 bg-transparent text-ink-secondary';

/** What a row does besides opening: the right-click menu, renaming in place and dragging. */
export interface NoteRowActions {
  readonly onOpenNote: (path: string) => void;
  readonly onNoteMenu: (target: NoteMenuTarget) => void;
  /** The note or folder being renamed in place, if any. */
  readonly renamingPath: string | null;
  /** The new name, or null when the rename was cancelled. */
  readonly onRenameDone: (path: string, newName: string | null) => void;
  /** Starts dragging a note or folder; left out where rows can't be dragged. */
  readonly onDragStart?: (event: PointerEvent, path: string) => void;
  /** The folder clicked last, shown selected; New Note goes in it. */
  readonly selectedFolder?: string | null;
  readonly onSelectFolder?: (path: string) => void;
}

/** The drag in progress, so the dragged row fades and the folder under the pointer lights up. */
export interface TreeDragView {
  readonly path: string;
  readonly over: string | null | undefined;
}

interface FileTreeProps {
  readonly entries: readonly TreeEntry[];
  readonly openPath: string | null;
  readonly rowActions: NoteRowActions;
  readonly drag: TreeDragView | null;
  /** The tree's accessible name; a favorite folder is its own small tree. */
  readonly label?: string;
}

/**
 * The vault's folders and notes. A folder stays open or closed as the user left it;
 * opening a note also opens the folders around it, so it can be seen.
 */
export function FileTree({ entries, openPath, rowActions, drag, label = 'Files' }: FileTreeProps) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => withFolders(new Set(), openPath));
  const [seenOpenPath, setSeenOpenPath] = useState(openPath);
  // Adjusted while rendering, not in an effect, so the tree never shows a closed frame first.
  if (openPath !== seenOpenPath) {
    setSeenOpenPath(openPath);
    setExpanded(withFolders(expanded, openPath));
  }

  function isExpanded(folder: string): boolean {
    // A new folder is renamed in place, so it shows open too.
    const isNew = rowActions.renamingPath === folder;
    return isNew || expanded.has(folder);
  }

  function toggleFolder(path: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  }

  const level = { isExpanded, openPath, onToggleFolder: toggleFolder, rowActions, drag };
  return (
    <ul className={list} role="tree" aria-label={label}>
      <TreeLevel entries={entries} depth={0} {...level} />
    </ul>
  );
}

interface TreeLevelProps {
  readonly entries: readonly TreeEntry[];
  readonly depth: number;
  readonly isExpanded: (folder: string) => boolean;
  readonly openPath: string | null;
  readonly onToggleFolder: (path: string) => void;
  readonly rowActions: NoteRowActions;
  readonly drag: TreeDragView | null;
}

function TreeLevel(props: TreeLevelProps) {
  return props.entries.map((entry) =>
    entry.kind === 'folder' ? <FolderItem key={entry.path} entry={entry} {...props} /> : <NoteItem key={entry.path} entry={entry} {...props} />,
  );
}

type ItemProps = TreeLevelProps & { readonly entry: TreeEntry };

/** A folder row and, when open, its notes. The whole item takes drops, so a note can land anywhere in it. */
function FolderItem({ entry, ...level }: ItemProps) {
  const { depth, isExpanded, onToggleFolder, rowActions, drag } = level;
  const isOpen = isExpanded(entry.path);
  const indent = { '--depth': depth } as CSSProperties;
  const dropProps = { [DROP_ATTRIBUTE]: entry.path };
  const folderRow =
    rowActions.renamingPath === entry.path ? (
      <RowShell icon="folder" indentClass={rowIndent} indent={indent}>
        <RenameField initialName={entry.name} onDone={(newName) => { rowActions.onRenameDone(entry.path, newName); }} />
      </RowShell>
    ) : (
      <button
        type="button"
        className={`${row} ${rowIndent}`}
        style={indent}
        data-drop={drag?.over === entry.path}
        data-dragging={drag?.path === entry.path}
        data-selected={rowActions.selectedFolder === entry.path}
        aria-pressed={rowActions.selectedFolder === entry.path}
        onClick={() => {
          onToggleFolder(entry.path);
          rowActions.onSelectFolder?.(entry.path);
        }}
        onContextMenu={(event) => { openRowMenu(event, entry.path, 'folder', rowActions); }}
        onPointerDown={(event) => { rowActions.onDragStart?.(event, entry.path); }}
      >
        {/* The icon shows the state: an open folder when its notes show. */}
        <Icon name={isOpen ? 'folderOpen' : 'folder'} />
        <span className="truncate">{entry.name}</span>
      </button>
    );

  return (
    <li role="treeitem" aria-expanded={isOpen} {...dropProps}>
      {folderRow}
      {isOpen && entry.children.length > 0 && (
        <ul className={list} role="group">
          <TreeLevel {...level} entries={entry.children} depth={depth + 1} />
        </ul>
      )}
    </li>
  );
}

function NoteItem({ entry, ...level }: ItemProps) {
  const { depth, isExpanded, onToggleFolder, openPath, rowActions, drag } = level;
  // A selected folder takes the highlight, so only one row looks active.
  const isCurrent = entry.path === openPath && (rowActions.selectedFolder ?? null) === null;
  const indent = { '--depth': depth } as CSSProperties;
  const noteButton = (
    <NoteRow path={entry.path} isCurrent={isCurrent} indent={indent} rowActions={rowActions} isDragged={drag?.path === entry.path} />
  );
  if (entry.children.length === 0) {
    return (
      <li role="treeitem" aria-selected={isCurrent}>
        {noteButton}
      </li>
    );
  }

  // A note folder that holds other notes: the chevron sits in the indent, before the note row.
  const folder = noteRoot(entry.path);
  const isOpen = isExpanded(folder);
  return (
    <li role="treeitem" aria-selected={isCurrent} aria-expanded={isOpen}>
      <div className="relative">
        {noteButton}
        <button
          type="button"
          className={classNames(chevron, isOpen && 'rotate-90')}
          style={indent}
          aria-label={isOpen ? 'Collapse' : 'Expand'}
          onClick={() => { onToggleFolder(folder); }}
        >
          <Icon name="chevron" />
        </button>
      </div>
      {isOpen && (
        <ul className={list} role="group">
          <TreeLevel {...level} entries={entry.children} depth={depth + 1} />
        </ul>
      )}
    </li>
  );
}

interface NoteRowProps {
  readonly path: string;
  readonly isCurrent: boolean;
  readonly indent: CSSProperties;
  readonly rowActions: NoteRowActions;
  readonly isDragged: boolean;
}

function NoteRow({ path, isCurrent, indent, rowActions, isDragged }: NoteRowProps) {
  if (rowActions.renamingPath === path) {
    return (
      <RowShell icon="note" indentClass={rowIndent} indent={indent}>
        <RenameField initialName={noteTitle(path)} onDone={(newName) => { rowActions.onRenameDone(path, newName); }} />
      </RowShell>
    );
  }
  return (
    <button
      type="button"
      className={`${row} ${rowIndent}`}
      style={indent}
      aria-current={isCurrent ? 'page' : undefined}
      data-dragging={isDragged}
      onClick={() => { rowActions.onOpenNote(path); }}
      onContextMenu={(event) => { openRowMenu(event, path, 'note', rowActions); }}
      onPointerDown={(event) => { rowActions.onDragStart?.(event, path); }}
    >
      <Icon name="note" />
      <span className="truncate">{noteTitle(path)}</span>
    </button>
  );
}

interface RowShellProps {
  readonly icon: IconName;
  readonly indentClass: string;
  readonly indent: CSSProperties;
  readonly children: ReactNode;
}

/** A row that holds a rename field instead of being a button. */
function RowShell({ icon, indentClass, indent, children }: RowShellProps) {
  return (
    <div className={`${row} ${indentClass}`} style={indent}>
      <Icon name={icon} />
      {children}
    </div>
  );
}

/** `expanded` plus every folder around the note at `path`. */
function withFolders(expanded: ReadonlySet<string>, path: string | null): ReadonlySet<string> {
  if (path === null) return expanded;
  const next = new Set(expanded);
  for (const folder of folderChain(path)) next.add(folder);
  return next;
}

export function openRowMenu(event: MouseEvent, path: string, kind: NoteMenuTarget['kind'], rowActions: Pick<NoteRowActions, 'onNoteMenu'>) {
  event.preventDefault();
  rowActions.onNoteMenu({ path, kind, x: event.clientX, y: event.clientY });
}
