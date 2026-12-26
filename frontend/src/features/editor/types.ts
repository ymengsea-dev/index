import type { EditorView } from '@codemirror/view';
import type { IconName } from '../../shared/types.ts';
import type { InlineViewHost } from '../database/types.ts';
import type { OutputStream, RunOutcome, ViewKind } from '../../shared/ipc/types.ts';
import type { TABLE_COLORS } from './utils/tableMeta.ts';

export interface CodeRunRequest {
  runId: string;
  path: string;
  language: string;
  code: string;
}

/** Spaces added after a click on a blank code line, removed again if nothing is typed there. */
export interface Padding {
  readonly from: number;
  readonly to: number;
}

/** What the editor needs from the app to run code. NoteView provides it. */
export interface CodeRunHost {
  /** Fence labels that have a runner in settings.local.json (E-14). */
  readonly labels: ReadonlySet<string>;
  /** Starts a run. Progress comes back through the effects below. */
  readonly start: (view: EditorView, block: CodeBlock) => void;
  readonly stop: (runId: string) => void;
}

/** Starts the block at `blockFrom`; set by codeRun.ts so the widgets need no import of it. */
export type RunAction = (view: EditorView, blockFrom: number) => void;

export type PanelAction = (view: EditorView, runId: string) => void;

/** One choice of the size control: a preset width, or null for the image's own size. */
export interface SizeChoice {
  readonly label: string;
  /** What the segment shows: a letter such as "S", or an icon when there is one. */
  readonly letter: string;
  readonly icon?: IconName;
  readonly width: number | null;
}

/** One row of a block's menu (an image's right-click menu, a table's ⋯ menu). */
export type MenuEntry =
  | {
      readonly kind: 'action';
      readonly label: string;
      readonly icon: IconName;
      readonly run: () => void;
      /** Stays open afterwards, for changes made a few times in a row, such as rotating. */
      readonly keepOpen?: boolean;
    }
  | {
      readonly kind: 'sizes';
      readonly choices: readonly SizeChoice[];
      /** The image's width now, so its segment shows as chosen. */
      readonly current: number | null;
      readonly pick: (width: number | null) => void;
    }
  | {
      /** A small heading over one or more groups side by side; choosing keeps the menu open. */
      readonly kind: 'choices';
      readonly label: string;
      readonly groups: readonly ChoiceGroup[];
    }
  | { readonly kind: 'separator' };

/** One control of a `choices` section: icon segments, or a row of colour dots. */
export interface ChoiceGroup {
  readonly label: string;
  readonly look: 'segments' | 'swatches';
  readonly choices: readonly Choice[];
  readonly current: string | null;
  readonly pick: (value: string) => void;
}

/** One choice: an icon, or a colour swatch (a CSS colour from a token). */
export interface Choice {
  readonly label: string;
  readonly value: string;
  readonly icon?: IconName;
  readonly swatch?: string;
}

export interface EditorOptions {
  readonly context: NoteContext;
  readonly showLineNumbers: boolean;
  readonly codeRunner: CodeRunHost | null;
  /** Created once per note, so it never needs to change. */
  readonly inlineViewHost: InlineViewHost;
  readonly imageHost: ImageHost;
  readonly onSave: () => void;
}

/**
 * The Markdown at the start of a block line that the page never shows, as on a Notion
 * page: `## `, `> `, `- ` and `- [ ] `. It always ends in a space, so a lone `#`
 * stays visible while you type.
 */
export type BlockMark =
  | { readonly kind: 'heading'; readonly from: number; readonly to: number; readonly level: number }
  | { readonly kind: 'quote' | 'bullet'; readonly from: number; readonly to: number }
  | { readonly kind: 'task'; readonly from: number; readonly to: number; readonly markerFrom: number; readonly checked: boolean };

/**
 * Lines drawn as something else: a code block's fences, `---` as a rule, and the blank
 * line a quote needs before the next paragraph (`quote-gap`), which takes no space.
 */
export type HiddenLine = 'open-fence' | 'close-fence' | 'rule' | 'quote-gap';

/** Where the open note lives, so previews can find images next to it. */
export interface NoteContext {
  readonly vaultRoot: string;
  readonly notePath: string;
}

/** One text size the bar offers; `glyph` is what the button shows, `className` sizes it. */
export interface TextSizeChoice {
  readonly value: string;
  readonly label: string;
  readonly glyph: string;
  readonly className: string;
}

/** Text alignment the bar can set, for table cells. */
export type TextAlign = 'left' | 'center' | 'right';

export interface ToolbarState {
  /** The marks the whole selection has, shown pressed. */
  readonly marks: ReadonlySet<Mark>;
  readonly sizes: readonly TextSizeChoice[];
  readonly size: string;
  /** Set where alignment applies (a table column); the bar then shows Left, Center and Right. */
  readonly align?: TextAlign;
}

export interface ToolbarActions {
  readonly toggle: (mark: Mark) => void;
  readonly setSize: (value: string) => void;
  readonly setAlign?: (align: TextAlign) => void;
}

/** What the crop box ends with: a crop (null for the whole image), or nothing when cancelled. */
export type CropResult = { readonly crop: CropRect | null } | 'cancel';

/** One picture block: where its line is, and the file it shows. */
export interface ShownImage {
  readonly view: EditorView;
  /** Where the image's line starts now. Edits redraw the block, so it is asked each time. */
  readonly lineStart: () => number;
  /** The image's vault path. */
  readonly path: string;
  readonly url: string;
}

/** Which edge a handle sits on. Dragging the left one outward (to the left) also grows the image. */
export type Edge = 'left' | 'right';

/** What the editor needs from the app to add and handle images. NoteView provides it. */
export interface ImageHost {
  /** Asks for an image, copies it into the vault and returns its Markdown, or null if cancelled. */
  readonly add: () => Promise<string | null>;
  /** Shows the file in Finder. */
  readonly reveal: (path: string) => Promise<void>;
  /** Tells the user that something went wrong. */
  readonly showError: (cause: unknown) => void;
}

export type InsertedText = Pick<SlashItem, 'text' | 'cursor' | 'blankLineBefore'>;

export interface SelectedCell {
  readonly block: HTMLElement;
  readonly cell: HTMLTableCellElement;
}

export type PickerRow =
  | { readonly kind: 'option'; readonly option: SelectOption; readonly chosen: boolean }
  | { readonly kind: 'add'; readonly name: string; readonly color: TableColor }
  | { readonly kind: 'clear' };

export interface RowActions {
  readonly choose: (name: string) => void;
  readonly recolor: (name: string) => void;
  readonly remove: (name: string) => void;
}

/** Where a cell is in the table: row 0 is the header. */
export interface CellPlace {
  readonly row: number;
  readonly column: number;
}

/** The pills on the table's edges: menus on the top and left, adders on the bottom and right. */
export interface Grips {
  readonly column: HTMLElement;
  readonly row: HTMLElement;
  readonly addRow: HTMLElement;
  readonly addColumn: HTMLElement;
}

/** What a menu works on. The table is found again for each choice, since a change can draw it again. */
export interface MenuTarget {
  readonly view: EditorView;
  readonly tableStart: number;
}

export type Axis = 'column' | 'row';

/** One fenced code block in a note. */
export interface CodeBlock {
  /** Where the block starts. Its output panel stays tied to this position. */
  readonly from: number;
  /** The end of its last line, where the output panel goes. */
  readonly end: number;
  /** The first word after the opening fence, in lowercase, such as `js`. */
  readonly label: string;
  readonly code: string;
}

export type Turn = 'left' | 'right';

export type Corner = 'nw' | 'ne' | 'sw' | 'se';

/**
 * A line that holds only an image, `![cat](assets/cat.png)`, shown as a picture block.
 * Edits never touch the image file. They live in the alt text, `|`-separated as Obsidian
 * does with widths: `![cat|320|crop=10,0,80,100|rot=90](assets/cat.png "A caption")`.
 */
export interface ImageLine {
  readonly alt: string;
  /** Width in pixels, or null to show the image at its own size, up to the page width. */
  readonly width: number | null;
  /** The part shown, in percent of the rotated image, or null for all of it. */
  readonly crop: CropRect | null;
  readonly rotation: Rotation;
  /** Shown under the image. Stored as the Markdown title, so other apps keep it. */
  readonly caption: string | null;
  /** `|` parts this app doesn't know, kept as they were. */
  readonly extra: readonly string[];
  readonly link: string;
}

export interface CropRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export type Rotation = 0 | 90 | 180 | 270;

/** Inline marks a table cell can hold, written as Markdown: `**`, `*`, `~~`, `==`. */
export type Mark = 'bold' | 'italic' | 'strike' | 'highlight';

/** A stretch of text with the same marks. A cell is a list of these, flat, so a selection maps onto it directly. */
export interface Run {
  readonly text: string;
  readonly marks: ReadonlySet<Mark>;
}

/** A tree of marks, for writing Markdown and drawing cells: neighbours with the same mark share one node. */
export type MarkNode = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'mark'; readonly mark: Mark; readonly children: MarkNode[] };

export interface OutputSegment {
  readonly stream: OutputStream;
  readonly text: string;
}

export type RunState =
  | { readonly kind: 'running' }
  | { readonly kind: 'finished'; readonly outcome: RunOutcome; readonly millis: number }
  | { readonly kind: 'failed'; readonly message: string };

/** The output panel under one code block (E-12). Output is not saved into the note. */
export interface RunPanel {
  readonly runId: string;
  /** Where the block starts, moved along as the text around it changes. */
  readonly blockFrom: number;
  readonly state: RunState;
  readonly segments: readonly OutputSegment[];
  /** The size limit, once the output reached it. */
  readonly truncatedAt: number | null;
}

/** The tile in front of a menu entry: a few characters, or a line icon. */
export type SlashGlyph = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'icon'; readonly icon: IconName };

/** One entry in the `/` menu (E-4). */
export interface SlashItem {
  readonly label: string;
  readonly glyph: SlashGlyph;
  /** The Markdown inserted in place of the `/` and what was typed after it. */
  readonly text: string;
  /** Where the cursor lands, counted from the start of `text`. */
  readonly cursor: number;
  readonly blankLineBefore: BlankLineBefore;
}

/**
 * When the block needs an empty line above it to parse. Tables and code need one under any
 * text. An empty `- ` or `1. ` needs one under a paragraph only: there `-` would turn the
 * paragraph into a heading, and `1.` would join it.
 */
export type BlankLineBefore = 'always' | 'afterParagraph' | 'never';

/** A `/` menu entry that makes a list or board view inside the note. */
export interface ViewSlashItem {
  readonly label: string;
  readonly glyph: SlashGlyph;
  readonly kind: ViewKind;
}

/** How a column's text lines up; `none` is a plain `---` in the Markdown, shown left. */
export type ColumnAlign = 'none' | 'left' | 'center' | 'right';

export interface TableColumn {
  /** Pixels; 0 fits the text. */
  readonly width: number;
  /** Kept in the Markdown's `| :-: |` line, so other apps show it too. */
  readonly align: ColumnAlign;
  /** The options of a select column, or null for a text column. */
  readonly options: SelectOption[] | null;
}

/** A Markdown table as cell text: the header row first, then the body rows. */
export interface TableText {
  readonly rows: string[][];
  /** The `| --- |` line, kept as written while the columns and their alignment stay the same. */
  readonly delimiter: string;
  readonly columns: TableColumn[];
  /** Pixels per row; 0 fits the text. */
  readonly heights: number[];
  /** Each cell's text size, per row, per column. */
  readonly fontSizes: CellSize[][];
  readonly options: TableOptions;
}

/** The parts an edit works on. The `| --- |` line comes from the note when written. */
export type TableShape = Omit<TableText, 'delimiter'>;

export type TableColor = (typeof TABLE_COLORS)[number];

/** Where text sits in a cell taller than it; `top` is the default. */
export type VerticalAlign = 'top' | 'middle' | 'bottom';

export interface SelectOption {
  readonly name: string;
  readonly color: TableColor;
}

/** Settings for the whole table. */
export interface TableOptions {
  /** The tint behind the table, or null for none. */
  readonly color: TableColor | null;
  /** Where text sits in every cell, top to bottom. */
  readonly valign: VerticalAlign;
  /** The name over the table, like a board's; empty shows a placeholder. */
  readonly title: string;
  readonly showTitle: boolean;
}

/** A cell's text size, set from the selection toolbar; Markdown has none, so it lives here. */
export type CellSize = 'small' | 'normal' | 'large';

export interface TableMeta {
  readonly widths: number[];
  readonly heights: number[];
  /** Per column: the options of a select column, or null for a text column. */
  readonly selects: (SelectOption[] | null)[];
  /** Per row, per column. */
  readonly fontSizes: CellSize[][];
  readonly options: TableOptions;
}

/** Wraps or unwraps part of a line of note text in a Markdown marker, as the selection toolbar does. */
export interface WrapResult {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}
