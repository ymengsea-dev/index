import { invoke, listen } from '../../shared/ipc/client.ts';
import type { IoOutcome, IoProgress, UnlistenFn, ZipOptions, AppInfo, Theme, ThemeFile, TrashEntry } from '../../shared/ipc/types.ts';

/** Rust calls for import and export jobs. Only one job runs at a time. */

export function exportVaultZip(options: ZipOptions): Promise<null> {
  return invoke('io_export_zip', { options });
}

export function cancelIoJob(): Promise<null> {
  return invoke('io_cancel', {});
}

export function onIoProgress(handler: (progress: IoProgress) => void): Promise<UnlistenFn> {
  return listen('io-progress', handler);
}

/** Every import or export ends with this event, even when cancelled or failed. */
export function onIoFinished(handler: (outcome: IoOutcome) => void): Promise<UnlistenFn> {
  return listen('io-finished', handler);
}

/** Rust calls for the Settings page. Loading and saving settings is in `shared/settings`. */

export function getAppInfo(): Promise<AppInfo> {
  return invoke('app_info', {});
}

/** Null when the user cancelled the file picker. */
export function importThemeFile(): Promise<Theme | null> {
  return invoke('theme_import', {});
}

export function exportThemeFile(theme: ThemeFile): Promise<null> {
  return invoke('theme_export', { theme });
}

/** Archived notes and folders, newest first (`.vault/trash` on disk). */
export function listArchive(): Promise<TrashEntry[]> {
  return invoke('trash_list', {});
}

/** Returns the restored note's path. */
export function restoreFromArchive(id: string): Promise<string> {
  return invoke('trash_restore', { id });
}

/** Removes one archived note for good. */
export function deleteFromArchive(id: string): Promise<null> {
  return invoke('trash_remove', { id });
}
