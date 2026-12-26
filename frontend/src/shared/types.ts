import type { ReactNode } from 'react';
import type { PATHS } from './components/ui/iconPaths.ts';
import type { SettingsSnapshot, VaultSettings, VaultChange, VaultInfo, TreeEntry, ThemeColors } from './ipc/types.ts';

export interface ConfirmDialogProps {
  readonly title: string;
  readonly confirmLabel: string;
  readonly children: ReactNode;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export interface EmptyStateProps {
  readonly title: string;
  readonly children: ReactNode;
  /** The one primary action for this screen, if it has one. */
  readonly action?: CommandId;
}

export interface MenuItem {
  readonly label: string;
  readonly onSelect: () => void;
  readonly disabled?: boolean;
  readonly icon?: IconName;
  /** Draws a rule above the item, to set apart a destructive one. */
  readonly separatorBefore?: boolean;
}

export interface MenuProps {
  /** Accessible name of the button that opens the menu. */
  readonly label: string;
  readonly items: readonly MenuItem[];
  /** Extra controls under the items, such as a type picker. */
  readonly children?: ReactNode;
  /** Extra classes for where the menu sits in its parent. */
  readonly className?: string;
}

export type IconName = keyof typeof PATHS;

export interface AppearanceContextValue {
  /** Built-in themes first, then the vault's own. */
  readonly themes: readonly ThemeChoice[];
  readonly reloadThemes: () => Promise<void>;
}

export interface SettingsContextValue {
  /** The open vault's settings, or null while loading or with no vault. */
  readonly snapshot: SettingsSnapshot | null;
  readonly updateVaultSettings: (settings: VaultSettings) => void;
  /** Remembers which note to reopen on the next launch. */
  readonly rememberLastNote: (path: string | null) => void;
}

export type ChangeListener = (change: VaultChange) => void;

export interface VaultContextValue {
  /** The open vault, or null before a folder is chosen. */
  readonly info: VaultInfo | null;
  /** True while the app opens the vault from last time, or `~/Index` on first launch. */
  readonly opening: boolean;
  readonly tree: readonly TreeEntry[]; // list shown in the sidebar
  /** The last error to show the user, or null. */
  readonly error: string | null;
  readonly chooseVault: () => Promise<void>; // 
  readonly refreshTree: () => Promise<void>; // reload tree shown in sidebar
  readonly showError: (error: unknown) => void;
  readonly clearError: () => void;
  /** Hears about changes made in other apps. Returns a function that stops listening. */
  readonly subscribeToChanges: (listener: ChangeListener) => () => void;
}

/**
 * Every user action. Menus, shortcuts, the palette and buttons call these by id,
 * so each action exists once and can be rebound (S-7, U-8).
 */
export type CommandId =
  | 'vault.open'
  | 'note.new'
  | 'folder.new'
  | 'note.delete'
  | 'code.run'
  | 'book.import'
  | 'io.importFolder'
  | 'io.importFiles'
  | 'note.exportMarkdown'
  | 'note.exportHtml'
  | 'search.quickOpen'
  | 'sidebar.toggle'
  | 'go.notes'
  | 'go.search'
  | 'go.books'
  | 'go.archive'
  | 'go.io'
  | 'app.settings';

export interface Command {
  readonly title: string;
  /** Default binding in settings format, for example `Mod-p`. */
  readonly shortcut?: string;
  /** False until the feature behind the command exists or can run. */
  readonly enabled: boolean;
  readonly run: () => void;
}

export type CommandTable = Readonly<Record<CommandId, Command>>;

/** Work that must finish before the app quits, such as saving the open note. */
export type Flush = () => Promise<void>;

export type Scheme = 'light' | 'dark';

/** A theme to choose from: built-in, or a file in `.vault/themes/`. */
export interface ThemeChoice {
  readonly id: string;
  readonly name: string;
  readonly light: ThemeColors;
  readonly dark: ThemeColors;
  readonly builtIn: boolean;
}

/**
 * Key bindings use the settings-file format from S-7, for example `Mod-p` or `Mod-Shift-n`.
 * `Mod` is Command on macOS.
 */
export interface ParsedShortcut {
  readonly key: string;
  readonly mod: boolean;
  readonly shift: boolean;
  readonly alt: boolean;
  readonly ctrl: boolean;
}

export interface KeyPress {
  readonly key: string;
  readonly metaKey: boolean;
  readonly shiftKey: boolean;
  readonly altKey: boolean;
  readonly ctrlKey: boolean;
}

/** Every colour a theme sets. Built-in themes set them all; theme files may leave some out. */
export type Palette = Required<ThemeColors>;

export interface BuiltInTheme {
  readonly id: string;
  readonly name: string;
  readonly light: Palette;
  readonly dark: Palette;
}
