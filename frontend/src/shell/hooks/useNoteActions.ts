import { useCallback } from 'react';
import { useVault } from '../../shared/vault/index.ts';
import { createFolder as createFolderIn, createNoteInFolder, deleteNoteForever, moveNoteToFolder, moveNoteToTrash, renameNoteFile } from '../api/notesApi.ts';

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

const NEW_FOLDER = 'New Folder';

/** Create, archive, delete, rename and move. Each action refreshes the sidebar tree, then reports back. */
export function useNoteActions(newNoteFolder: string | null, events: NoteActionEvents): NoteActions {
  const { refreshTree, showError } = useVault();
  const { onCreated, onPathChanged, onRemoved } = events;

  const createNoteIn = useCallback(
    async (folder: string | null) => {
      try {
        const created = await createNoteInFolder(folder);
        await refreshTree();
        onCreated(created.path);
      } catch (cause) {
        showError(cause);
      }
    },
    [onCreated, refreshTree, showError],
  );
  const createNote = useCallback(
    () => createNoteIn(newNoteFolder),
    [newNoteFolder, createNoteIn],
  );

  const createFolder = useCallback(
    async (parent: string | null) => {
      try {
        const created = await createFolderIn(parent, NEW_FOLDER);
        await refreshTree();
        return created;
      } catch (cause) {
        showError(cause);
        return null;
      }
    },
    [refreshTree, showError],
  );

  const removeNote = useCallback(
    async (path: string, remove: (path: string) => Promise<unknown>) => {
      try {
        await remove(path);
        await refreshTree();
        onRemoved(path);
      } catch (cause) {
        showError(cause);
      }
    },
    [onRemoved, refreshTree, showError],
  );
  const archiveNote = useCallback((path: string) => removeNote(path, moveNoteToTrash), [removeNote]);
  const deleteNote = useCallback((path: string) => removeNote(path, deleteNoteForever), [removeNote]);

  const renameNote = useCallback(
    async (path: string, newName: string) => {
      try {
        const renamed = await renameNoteFile(path, newName);
        await refreshTree();
        onPathChanged(path, renamed);
      } catch (cause) {
        showError(cause);
      }
    },
    [onPathChanged, refreshTree, showError],
  );

  const moveNote = useCallback(
    async (path: string, folder: string | null) => {
      try {
        const moved = await moveNoteToFolder(path, folder);
        await refreshTree();
        onPathChanged(path, moved);
      } catch (cause) {
        showError(cause);
      }
    },
    [onPathChanged, refreshTree, showError],
  );

  return { createNote, createNoteIn, createFolder, archiveNote, deleteNote, renameNote, moveNote };
}
