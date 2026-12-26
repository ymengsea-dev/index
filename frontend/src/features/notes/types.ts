import type { NoteContext, CodeRunHost, ImageHost } from '../editor/types.ts';
import type { InlineViewHost } from '../database/types.ts';
import type { Ref } from 'react';
import type { NoteFile } from '../../shared/ipc/types.ts';

/** What a board card's page shows under its title. */
export interface CardFields {
  /** The front matter key whose value is the card's column or group, such as `status`; null hides Status. */
  readonly statusKey: string | null;
  /** Every column; the value `''` is "No value". */
  readonly statusOptions: readonly { readonly value: string; readonly label: string }[];
}

export interface CardPropertiesProps {
  readonly fields: CardFields;
  readonly frontMatter: string;
  /** Saves new front matter through the open editor, like typing. */
  readonly onChange: (frontMatter: string) => void;
}

export interface ConflictBarProps {
  readonly onKeepMine: () => void;
  readonly onTakeTheirs: () => void;
}

/** What the note view can ask of the editor. */
export interface NoteEditorHandle {
  getText: () => string;
  /** Starts tracking typing from now and returns the text to save. */
  beginSave: () => string;
  /** Applies what the save changed (such as a new key), keeping any typing since `beginSave`. */
  finishSave: (sentText: string, savedText: string) => void;
  /** Replaces the text with a version from disk, keeping the cursor where it can. */
  replaceText: (text: string) => void;
  /** Runs the code block under the cursor, if it has a runner (E-11). */
  runCodeAtCursor: () => void;
  getFrontMatter: () => string;
  /** Replaces the front matter, such as for a new page icon, and saves it like typing. */
  setFrontMatter: (frontMatter: string) => void;
  focus: () => void;
}

export interface NoteEditorProps {
  readonly initialText: string;
  readonly context: NoteContext;
  readonly showLineNumbers: boolean;
  readonly codeRunner: CodeRunHost | null;
  readonly inlineViewHost: InlineViewHost;
  readonly imageHost: ImageHost;
  /** False when the title should take focus first, as for a new note. */
  readonly autoFocus: boolean;
  /** Called with the front matter when the note opens and whenever it changes. */
  readonly onFrontMatter: (frontMatter: string) => void;
  readonly onEdit: () => void;
  readonly onBlur: () => void;
  readonly onSave: () => void;
  /** Gets the final text just before the editor closes. */
  readonly onClose: (text: string) => void;
  readonly ref: Ref<NoteEditorHandle>;
}

export interface NoteHeaderProps {
  readonly path: string;
  /** The emoji, or null for the default; `undefined` hides the icon, as on a board card. */
  readonly icon: string | null | undefined;
  readonly onIconChange: (icon: string | null) => void;
  readonly onRename: (newName: string) => void;
  /** Enter in the title moves on to the note's text. */
  readonly onTitleDone: () => void;
}

/** What the app shell can ask of the open note, for commands such as ⌘↩. */
export interface NoteViewHandle {
  runCodeAtCursor: () => void;
  /** Saves, then moves the note to `folder` (null for the vault root). */
  moveToFolder: (folder: string | null) => void;
  /** Saves, then renames the note, as when the sidebar renames the open note. */
  renameTo: (newName: string) => void;
}

export interface NoteViewProps {
  readonly path: string;
  readonly onRename: (newName: string) => void;
  readonly onMove: (folder: string | null) => void;
  /** From a list or board inside the note. */
  readonly onOpenNote: (path: string) => void;
  /** Set for a board card's page: no icon, and its status, author and comments under the title. */
  readonly card?: CardFields;
  readonly ref?: Ref<NoteViewHandle>;
}

export interface PageIconProps {
  /** The emoji from the note's front matter, or null for the default icon. */
  readonly icon: string | null;
  readonly onChange: (icon: string | null) => void;
}

/** `conflict` means the file changed on disk while there were unsaved edits (V-7). */
export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'conflict';

export interface NoteSaver {
  readonly status: SaveStatus;
  /** Call once the note is loaded: the version on disk the editor starts from. */
  readonly start: (note: NoteFile) => void;
  readonly onEdit: () => void;
  readonly saveNow: () => Promise<void>;
  /** Saves the editor's final text when it closes (switching notes). */
  readonly saveOnClose: (text: string) => void;
  readonly keepMine: () => Promise<void>;
  readonly takeTheirs: () => Promise<void>;
}

/** A comment on a board card, kept in its front matter as `"2026-11-29 14:05 · Looks good"`. */
export interface CardComment {
  /** Local time, `YYYY-MM-DD HH:MM`. */
  readonly at: string;
  readonly text: string;
}

/** A note's text cut into its YAML front matter (with both fences) and the body after it. */
export interface NoteParts {
  readonly frontMatter: string;
  readonly body: string;
}

/** One replacement that turns `before` into `after`: `before[from..to]` becomes `insert`. */
export interface TextChange {
  readonly from: number;
  readonly to: number;
  readonly insert: string;
}
