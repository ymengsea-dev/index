import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import type { NoteViewHandle } from '../../notes/index.ts';
import { noteLocation, treeHasPath } from '../../../shared/lib/names.ts';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { removePath, replacePath } from '../logic/noteLists.ts';
import type { NoteMenuActions } from '../components/NoteContextMenu.tsx';
import { useFavorites } from './useFavorites.ts';
import { useNoteActions, type NoteActions } from './useNoteActions.ts';
import { useNoteTabs, type NoteTabs } from './useNoteTabs.ts';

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

/**
 * Notes as the shell sees them: the open note and its tabs, favorites, and the actions
 * that keep both in step when a note is renamed, moved or archived.
 * `onShowNotes` switches the main area to the notes page.
 */
export function useNoteWorkspace(onShowNotes: () => void): NoteWorkspace {
  const { info, tree } = useVault();
  const noteRef = useRef<NoteViewHandle>(null);
  const noteTabs = useNoteTabs(info?.root ?? null, tree);
  const favorites = useFavorites();
  const [removeRequest, setRemoveRequest] = useState<RemoveRequest | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [chosenFolder, setChosenFolder] = useState<string | null>(null);
  const selectedFolder = chosenFolder !== null && treeHasPath(tree, chosenFolder) ? chosenFolder : null;
  // New notes go in the selected folder, else next to the open note, else in the vault root.
  const openNote = noteTabs.openPath;
  const newNoteFolder = selectedFolder ?? (openNote === null ? null : noteLocation(openNote));

  // object for tabs
  const tabs = useMemo<NoteTabs>(
    () => ({
      ...noteTabs,
      show: (path) => {
        noteTabs.show(path);
        if (path === null) return;
        setChosenFolder(null);
        onShowNotes();
      },
      showInNewTab: (path) => {
        noteTabs.showInNewTab(path);
        setChosenFolder(null);
        onShowNotes();
      },
    }),
    [noteTabs, onShowNotes],
  );

  const actions = useNoteActions(newNoteFolder, {
    onCreated: tabs.show,
    onPathChanged: (oldPath, newPath) => {
      noteTabs.pathChanged(oldPath, newPath);
      favorites.pathChanged(oldPath, newPath);
      setChosenFolder((folder) => (folder === null ? null : (replacePath([folder], oldPath, newPath)[0] ?? null)));
    },
    onRemoved: (path) => {
      noteTabs.removed(path);
      favorites.removed(path);
      setChosenFolder((folder) => (folder === null ? null : (removePath([folder], path)[0] ?? null)));
    },
  });

  const { openPath } = noteTabs;
  const { renameNote, archiveNote, deleteNote, createFolder, createNoteIn } = actions;
  const newFolder = useCallback(
    (parent: string | null) => {
      void createFolder(parent).then((created) => {
        if (created !== null) setRenamingPath(created);
      });
    },
    [createFolder],
  );

  const renameFromSidebar = useCallback(
    (path: string, newName: string) => {
      const openEditor = path === openPath ? noteRef.current : null;
      if (openEditor !== null) {
        openEditor.renameTo(newName);
        return;
      }
      void renameNote(path, newName);
    },
    [openPath, renameNote],
  );

  const runCodeAtCursor = useCallback(() => {
    noteRef.current?.runCodeAtCursor();
  }, []);

  const answerRemove = useCallback(
    (confirmed: boolean) => {
      setRemoveRequest(null);
      if (!confirmed || removeRequest === null) return;
      const remove = removeRequest.kind === 'archive' ? archiveNote : deleteNote;
      void remove(removeRequest.path);
    },
    [removeRequest, archiveNote, deleteNote],
  );
  const askToArchive = useCallback((path: string) => { setRemoveRequest({ path, kind: 'archive' }); }, []);
  const askToDelete = useCallback((path: string) => { setRemoveRequest({ path, kind: 'delete' }); }, []);

  const menuActions: NoteWorkspace['menuActions'] = {
    isFavorite: favorites.isFavorite,
    toggleFavorite: favorites.toggle,
    openInNewTab: tabs.showInNewTab,
    askToArchive,
    askToDelete,
    newNoteIn: (folder) => { void createNoteIn(folder); },
    newFolderIn: newFolder,
  };

  return {
    noteRef,
    runCodeAtCursor,
    tabs,
    favorites: favorites.paths,
    actions,
    menuActions,
    selectedFolder,
    selectFolder: setChosenFolder,
    renamingPath,
    setRenamingPath,
    newFolder,
    renameFromSidebar,
    removeRequest,
    askToArchive,
    answerRemove,
  };
}
