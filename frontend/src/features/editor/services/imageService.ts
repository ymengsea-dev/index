import { invoke } from '../../../shared/ipc/index.ts';

/** Picks an image and copies it into the note's `assets/`. Returns its vault path, or null if cancelled. */
export function addImage(note: string): Promise<string | null> {
  return invoke('note_add_image', { note });
}
