import { invoke } from '../../shared/ipc/client.ts';
import type { ContentHash, NoteFile } from '../../shared/ipc/types.ts';

/** Rust calls for the open note. Reading a note is in `shared/vault`. */

/** Saves only if the file still matches `expectedHash`; otherwise fails with `changed-on-disk`. */
export function saveNote(path: string, content: string, expectedHash: ContentHash): Promise<NoteFile> {
  return invoke('note_save', { path, content, expectedHash });
}

/** Opens Finder with the file selected. */
export function revealInFinder(path: string): Promise<null> {
  return invoke('note_reveal', { path });
}
