import type { AdoptReport, TreeEntry, SidebarSide } from '../../shared/ipc/types.ts';
import type { PointerEvent, CSSProperties, ReactNode, RefObject, PointerEvent as ReactPointerEvent } from 'react';
import type { IconName, CommandId } from '../../shared/types.ts';
import type { NoteViewHandle } from '../notes/types.ts';

export type Step = { kind: 'idle' } | { kind: 'review' } | { kind: 'working' } | { kind: 'done'; report: AdoptReport };

export interface AdoptReviewProps {
  readonly missing: readonly string[];
  readonly working: boolean;
  readonly onAdopt: () => void;
  readonly onCancel: () => void;
}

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

export interface FileTreeProps {
  readonly entries: readonly TreeEntry[];
  readonly openPath: string | null;
  readonly rowActions: NoteRowActions;
  readonly drag: TreeDragView | null;
  /** The tree's accessible name; a favorite folder is its own small tree. */
  readonly label?: string;
}

export interface TreeLevelProps {
  readonly entries: readonly TreeEntry[];
  readonly depth: number;
  readonly isExpanded: (folder: string) => boolean;
  readonly openPath: string | null;
  readonly onToggleFolder: (path: string) => void;
  readonly rowActions: NoteRowActions;
  readonly drag: TreeDragView | null;
}

export type ItemProps = TreeLevelProps & { readonly entry: TreeEntry };

export interface NoteRowProps {
  readonly path: string;
  readonly isCurrent: boolean;
  readonly indent: CSSProperties;
  readonly rowActions: NoteRowActions;
  readonly isDragged: boolean;
}

export interface RowShellProps {
  readonly icon: IconName;
  readonly indentClass: string;
  readonly indent: CSSProperties;
  readonly children: ReactNode;
}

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

export interface NoteContextMenuProps {
  readonly target: NoteMenuTarget;
  readonly actions: NoteMenuActions;
  readonly onRename: (path: string) => void;
  readonly onClose: () => void;
}

export interface RowsProps {
  readonly path: string;
  readonly actions: NoteMenuActions;
  readonly choose: (action: () => void) => void;
  readonly onRename: (path: string) => void;
}

export interface NoteTabsProps {
  readonly tabs: readonly string[];
  readonly openPath: string | null;
  readonly onSelect: (path: string) => void;
  readonly onClose: (path: string) => void;
}

export interface RenameFieldProps {
  readonly initialName: string;
  /** The new name, or null when nothing changed or the user pressed Escape. */
  readonly onDone: (newName: string | null) => void;
}

export interface SidebarProps {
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

export interface Favorites {
  /** Favorite notes and folders that still exist, in the order they were added. */
  readonly paths: readonly string[]; // favorite currently exist in the vault
  readonly isFavorite: (path: string) => boolean; // where path is save favorite
  readonly toggle: (path: string) => void; // pin or unpin
  readonly pathChanged: (oldPath: string, newPath: string) => void; // keep favorite point at the right place after rename or mvoe
  readonly removed: (path: string) => void;
}

// action contract such create, delete,rename, achieve
export interface NoteActions {
  /** A new note in the folder `useNoteActions` was given. */
  readonly createNote: () => Promise<void>;
  /** A new note in `folder`, or in the vault root when null. */
  readonly createNoteIn: (folder: string | null) => Promise<void>;
  /** A new "New Folder" in `parent`. Returns its path, or null when it failed. */
  readonly createFolder: (parent: string | null) => Promise<string | null>;
  readonly archiveNote: (path: string) => Promise<void>;
  readonly deleteNote: (path: string) => Promise<void>;
  readonly renameNote: (path: string, newName: string) => Promise<void>;
  readonly moveNote: (path: string, folder: string | null) => Promise<void>;
}

/** What the shell updates after an action: the open note, tabs and favorites. */
export interface NoteActionEvents {
  readonly onCreated: (path: string) => void;
  readonly onPathChanged: (oldPath: string, newPath: string) => void;
  /** After an archive or a delete. */
  readonly onRemoved: (path: string) => void;
}

/** The tabs and open note the user chose, per vault. A null path means no note is open. */
export interface ChosenNotes {
  readonly vaultRoot: string; // root path to vault
  readonly path: string | null; // 
  readonly tabs: readonly string[];
}

export interface NoteTabs {
  readonly openPath: string | null;
  readonly tabs: readonly string[];
  /** Opens a note in the current tab. */
  readonly show: (path: string | null) => void;
  readonly showInNewTab: (path: string) => void;
  readonly close: (path: string) => void;
  /** After a rename or move, so tabs follow the note. */
  readonly pathChanged: (oldPath: string, newPath: string) => void;
  /** After an archive: its tabs close. */
  readonly removed: (path: string) => void;
}

// remove has two type delete immedately or achieve for now
export interface RemoveRequest {
  readonly path: string;
  /** Archive keeps the note for a while in Settings → Archive; delete removes it for good. */
  readonly kind: 'archive' | 'delete';
}

export interface NoteWorkspace {
  // passed any notes view for workspace to draw
  readonly noteRef: RefObject<NoteViewHandle | null>; 
  /** ⌘↩ in the open note. */
  readonly runCodeAtCursor: () => void;
  readonly tabs: NoteTabs;
  readonly favorites: readonly string[];
  // note action suck as the slash command for writing
  readonly actions: NoteActions;
  /** The right-click menu's note-list actions; the shell adds export and Finder. */
  readonly menuActions: Omit<NoteMenuActions, 'exportMarkdown' | 'revealInFinder'>;
  /** The folder clicked last in the sidebar, where New Note goes; cleared when a note opens. */
  readonly selectedFolder: string | null;
  readonly selectFolder: (path: string | null) => void;
  /** The note or folder being renamed in place in the sidebar, if any. */
  readonly renamingPath: string | null;
  readonly setRenamingPath: (path: string | null) => void;
  /** Makes a folder in `parent` (null for the root) and starts renaming it. */
  readonly newFolder: (parent: string | null) => void;
  /** Renames from the sidebar; the open note saves first so no edit is left behind. */
  readonly renameFromSidebar: (path: string, newName: string) => void;
  /** The note waiting for "Archive?" or "Delete?" to be answered. */
  readonly removeRequest: RemoveRequest | null;
  readonly askToArchive: (path: string) => void;
  readonly answerRemove: (confirmed: boolean) => void;
}

export interface TreeDragState {
  readonly path: string;
  readonly x: number;
  readonly y: number;
  /** The folder under the pointer that would take the drop: a path, null for the root, undefined for none. */
  readonly over: string | null | undefined;
}

export interface TreeDrag {
  readonly dragging: TreeDragState | null;
  /** Put on a row's `onPointerDown` to make it draggable. */
  readonly startDrag: (event: ReactPointerEvent, path: string) => void;
}

export interface ClosedTab {
  readonly tabs: string[];
  /** The note to show next: the neighbour of a closed current tab, or null when none is left. */
  readonly open: string | null;
}

export type SectionId = 'notes' | 'search' | 'books' | 'settings';

export interface Section {
  readonly id: SectionId;
  readonly title: string;
  readonly icon: IconName;
  readonly command: CommandId;
}

/** What is being dragged: its folder (`Plan` for `Plan/main.md`) and where that folder sits now. */
export interface DraggedItem {
  readonly root: string;
  /** The folder holding it, or null at the vault root. */
  readonly location: string | null;
}
