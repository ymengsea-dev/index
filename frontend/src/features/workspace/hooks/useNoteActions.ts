import { useCallback } from 'react';
import { useVault } from '../../../shared/state/VaultProvider.tsx';
import { createFolder as createFolderIn, createNoteInFolder, deleteNoteForever, moveNoteToFolder, moveNoteToTrash, renameNoteFile } from '../services/noteActionsService.ts';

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

const NEW_FOLDER = 'New Folder';

/** Create, archive, delete, rename and move. Each action refreshes the sidebar tree, then reports back. */
export function useNoteActions(newNoteFolder: string | null, events: NoteActionEvents): NoteActions {
  const { refreshTree, showError } = useVault();
  const { onCreated, onPathChanged, onRemoved } = events;

  // create a note in a folder: right click + new note
  const createNoteIn = useCallback(
    // folder is the path of the folder to create the note
    async (folder: string | null) => {
      try {
        // called to rust throught notesAPI for create a folder like "Untitled/" with the file main.md inside
        const created = await createNoteInFolder(folder);
        await refreshTree(); // relaod sidebar
        // onCreated is a func that "useNoteWorkspace" handed in which open note in editor
        onCreated(created.path);
      } catch (cause) {
        showError(cause);
      }
    },
    [onCreated, refreshTree, showError], // this are the 3 outside thing that func used
  );

  // jsut shotcut for creating note: cmd + n, and it just called the createNoteIn func
  const createNote = useCallback(
    () => createNoteIn(newNoteFolder),
    [newNoteFolder, createNoteIn],
  );

  // create a group folder in sidebar
  const createFolder = useCallback(
    async (parent: string | null) => {
      try {
        // called to rust api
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

  // remove note 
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

  // achieve note: soft delete and still there for 30 day before permanent delete
  const archiveNote = useCallback((path: string) => removeNote(path, moveNoteToTrash), [removeNote]);

  // delete note immedately
  const deleteNote = useCallback((path: string) => removeNote(path, deleteNoteForever), [removeNote]);

  // rename note 
  const renameNote = useCallback(
    async (path: string, newName: string) => {
      try {
        // called rust api for rename 
        const renamed = await renameNoteFile(path, newName);
        await refreshTree();
        onPathChanged(path, renamed);
      } catch (cause) {
        showError(cause);
      }
    },
    [onPathChanged, refreshTree, showError],
  );

  // move note 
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
