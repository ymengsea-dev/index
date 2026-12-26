import { invoke, listen } from './ipc/client.ts';
import type { ThemeList, SettingsSnapshot, VaultSettings, NoteFile, TreeEntry, UnlistenFn, VaultChange, VaultInfo } from './ipc/types.ts';

/** Rust calls for themes: the built-in list plus files in `.vault/themes/`. */

export function listThemes(): Promise<ThemeList> {
  return invoke('theme_list', {});
}

/** Rust calls that load and save `.vault/settings.json` and `settings.local.json`. */

export function getSettings(): Promise<SettingsSnapshot> {
  return invoke('settings_get', {});
}

export function saveVaultSettings(settings: VaultSettings): Promise<null> {
  return invoke('settings_save_vault', { settings });
}

/** Remembers the open note for the next launch. Device-only, so it never syncs. */
export function saveLastNote(path: string | null): Promise<null> {
  return invoke('settings_save_local', { settings: { lastNote: path } });
}

/** Rust calls for the open vault. Editor, views and search all read notes, so `readNote` lives here. */

export function readNote(path: string): Promise<NoteFile> {
  return invoke('note_read', { path });
}

export function readVaultTree(): Promise<TreeEntry[]> {
  return invoke('vault_tree', {});
}

/** Null when the user cancelled the folder picker. */
export function pickVaultFolder(): Promise<VaultInfo | null> {
  return invoke('vault_choose', {});
}

/** Reopens the last vault; null when there is none. */
export function restoreVault(): Promise<VaultInfo | null> {
  return invoke('vault_restore', {});
}

export function onVaultChanged(handler: (changes: VaultChange[]) => void): Promise<UnlistenFn> {
  return listen('vault-changed', handler);
}
