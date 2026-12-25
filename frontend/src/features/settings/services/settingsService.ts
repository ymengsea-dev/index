import { invoke, type AppInfo, type Theme, type ThemeFile, type TrashEntry } from '../../../shared/ipc/index.ts';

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
