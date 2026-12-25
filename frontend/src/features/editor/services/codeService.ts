import { createChannel, invoke, type RunEvent } from '../../../shared/ipc/index.ts';

/** Rust calls for running code blocks. */

/** The languages listed in `settings.local.json` (E-11). */
export function listCodeRunners(): Promise<string[]> {
  return invoke('code_runners', {});
}

export interface CodeRunRequest {
  runId: string;
  path: string;
  language: string;
  code: string;
}

/** Starts a run; output arrives in order through `onEvent` until a `finished` event (E-12). */
export function startCodeRun(request: CodeRunRequest, onEvent: (event: RunEvent) => void): Promise<null> {
  const channel = createChannel<RunEvent>(onEvent);
  return invoke('code_run', { ...request, onEvent: channel });
}

export function stopCodeRun(runId: string): Promise<null> {
  return invoke('code_stop', { runId });
}
