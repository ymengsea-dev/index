import { createChannel, invoke } from '../../shared/ipc/client.ts';
import type { RunEvent } from '../../shared/ipc/types.ts';
import type { CodeRunRequest } from './types.ts';

/** Rust calls for running code blocks. */

/** The languages listed in `settings.local.json` (E-11). */
export function listCodeRunners(): Promise<string[]> {
  return invoke('code_runners', {});
}

/** Starts a run; output arrives in order through `onEvent` until a `finished` event (E-12). */
export function startCodeRun(request: CodeRunRequest, onEvent: (event: RunEvent) => void): Promise<null> {
  const channel = createChannel<RunEvent>(onEvent);
  return invoke('code_run', { ...request, onEvent: channel });
}

export function stopCodeRun(runId: string): Promise<null> {
  return invoke('code_stop', { runId });
}

/** Picks an image and copies it into the note's `assets/`. Returns its vault path, or null if cancelled. */
export function addImage(note: string): Promise<string | null> {
  return invoke('note_add_image', { note });
}
