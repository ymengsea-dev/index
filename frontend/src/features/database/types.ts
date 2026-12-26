import type { PropertyValue, ContentHash, ViewRow, ViewData, ViewDefinition, PropertyInfo, BoardColumn, RowGroup, PropertyType, ViewKind, ViewSource } from '../../shared/ipc/types.ts';
import type { ReactNode, PointerEvent as ReactPointerEvent, PointerEvent } from 'react';

export interface NotePropertyChange {
  path: string;
  key: string;
  value: PropertyValue;
  expectedHash: ContentHash;
}

export interface BoardCardMove {
  id: string;
  path: string;
  expectedHash: ContentHash;
  column: string;
  /** Card keys of the target column, in their new order. */
  order: string[];
}

/** What a card's page needs: its note, a way to rename it, and the board's columns. */
export interface CardPageProps {
  readonly path: string;
  readonly onRename: (newName: string) => void;
  /** The front matter key that places the row in a column or group, such as `status`; null hides Status. */
  readonly statusKey: string | null;
  /** Every column or group; the value `''` is "No value". */
  readonly statusOptions: readonly StatusOption[];
}

export interface StatusOption {
  readonly value: string;
  readonly label: string;
}

/**
 * Draws a card's note as a full page. The editor feature provides it, so views never
 * import the editor (which itself imports views).
 */
export type CardPageRenderer = (props: CardPageProps) => ReactNode;

export interface CardPanelProps {
  readonly view: OpenView;
  readonly card: ViewRow;
  readonly statusKey: string | null;
  readonly statusOptions: readonly StatusOption[];
  readonly renderPage: CardPageRenderer;
  readonly onClose: () => void;
}

export interface InlineViewProps {
  /** The note holding the ```` ```view ```` block. */
  readonly notePath: string;
  /** The database folder named in the block, next to the note file. */
  readonly folder: string;
  readonly onOpenNote: (path: string) => void;
  /** Draws a card's note in the side panel, from the editor feature. */
  readonly renderCardPage: CardPageRenderer;
}

export interface ViewOptionsProps {
  readonly view: OpenView;
  readonly data: ViewData;
}

export interface BoardCardProps {
  readonly card: ViewRow;
  readonly column: string;
  readonly definition: ViewDefinition;
  readonly properties: readonly PropertyInfo[];
  readonly drag: CardDrag;
  readonly onOpen: (card: ViewRow) => void;
  /** Archives the card's note; only cards of a board inside a note offer it. */
  readonly onDelete: ((card: ViewRow) => void) | null;
}

export interface CardTitleEditorProps {
  readonly card: ViewRow;
  /** The new title, or null when nothing changed or the edit was cancelled. */
  readonly onDone: (title: string | null) => void;
}

/** A card just added to `column`: the first key not in `keys` opens for typing. */
export interface PendingCard {
  readonly column: string;
  readonly keys: readonly string[];
}

export interface BoardViewProps {
  readonly view: OpenView;
  readonly data: ViewData;
  readonly columns: readonly BoardColumn[];
  readonly onOpenNote: (path: string) => void;
  /** Draws a database card's note in the side panel. */
  readonly renderCardPage?: CardPageRenderer;
}

export interface ColumnHeaderProps {
  readonly column: BoardColumn;
  /** The colour class of the column's dot. */
  readonly dot: string;
  readonly canMoveLeft: boolean;
  readonly canMoveRight: boolean;
  readonly onMove: (delta: number) => void;
  readonly canRemove: boolean;
  readonly onRemove: () => void;
  readonly onRename: (to: string) => void;
}

export interface ColumnSettingsProps {
  readonly view: OpenView;
  readonly definition: ViewDefinition;
  readonly columns: readonly BoardColumn[];
}

export interface ListHeaderProps {
  readonly definition: ViewDefinition;
  readonly properties: readonly PropertyInfo[];
  /** Widths while a column is being dragged wider or narrower. */
  readonly onResizing: (property: string, width: number) => void;
  readonly onSave: (definition: ViewDefinition) => void;
}

export interface TypePickerProps {
  readonly definition: ViewDefinition;
  readonly info: PropertyInfo | undefined;
  readonly property: string;
  readonly onSave: (definition: ViewDefinition) => void;
}

export interface ResizeHandleProps {
  readonly property: string;
  readonly onResizing: (property: string, width: number) => void;
  readonly onDone: (width: number) => void;
}

export interface ListViewProps {
  readonly view: OpenView;
  readonly data: ViewData;
  readonly groups: readonly RowGroup[];
  readonly onOpenNote: (path: string) => void;
  /** Draws a row's note in the side panel. Without it, a row opens in place of the page. */
  readonly renderCardPage?: CardPageRenderer;
}

export interface PropertyCellProps {
  readonly value: PropertyValue | undefined;
  readonly info: PropertyInfo | undefined;
  readonly editing: boolean;
  /** A new value, or null when the edit was cancelled. */
  readonly onCommit: (value: PropertyValue | null) => void;
}

export interface CellInputProps {
  readonly kind: PropertyType;
  readonly value: PropertyValue | undefined;
  readonly options: readonly string[];
  readonly onCommit: (value: PropertyValue | null) => void;
}

/** What the editor needs from the app to make and show views inside a note. NoteView provides it. */
export interface InlineViewHost {
  /** Makes a database folder in the note's folder. Returns its name, or null when it failed. */
  readonly create: (kind: ViewKind) => Promise<string | null>;
  /** Shows the database in `folder` inside `element`, which the editor owns. */
  readonly mount: (element: HTMLElement, folder: string) => void;
  readonly unmount: (element: HTMLElement) => void;
}

/** Where the card would land if dropped now. */
export interface DropTarget {
  readonly column: string;
  readonly beforeKey: string | null;
}

export interface CardDrag {
  /** The card being dragged, or null. */
  readonly draggingKey: string | null;
  readonly target: DropTarget | null;
  readonly startPress: (event: ReactPointerEvent, cardKey: string) => void;
  /** True right after a drag, so the click that ends it doesn't open the note. */
  readonly endedDrag: () => boolean;
}

export interface Press {
  readonly cardKey: string;
  readonly x: number;
  readonly y: number;
  dragging: boolean;
}

export interface MountedView {
  readonly element: HTMLElement;
  /** The database folder named in the block. */
  readonly folder: string;
  /** Stays the same while the widget lives, so React keeps the view's state. */
  readonly key: number;
}

export interface InlineViews {
  readonly host: InlineViewHost;
  /** Render these next to the editor. Portals keep the app's providers around each view. */
  readonly portals: ReactNode;
}

export interface OpenView {
  /** The view's rows and settings, or null while loading. */
  readonly data: ViewData | null;
  /** True for a list or board inside a note, whose cards open beside it rather than in place of it. */
  readonly isDatabase: boolean;
  /** Saves new settings (name, columns, grouping) and runs the view again. */
  readonly save: (definition: ViewDefinition) => void;
  /** Writes one front matter line of one row's note (L-5). */
  readonly setProperty: (row: ViewRow, name: string, value: PropertyValue) => void;
  /** Renames a row's note, which is its title. */
  readonly setTitle: (row: ViewRow, title: string) => void;
  /** Archives a row's note; it can be restored from the Archive. */
  readonly deleteRow: (row: ViewRow) => void;
  /** Moves a card on the board and saves the new card order (B-4, B-5). */
  readonly moveCard: (drop: CardDrop) => void;
  readonly renameColumn: (from: string, to: string) => void;
  /** Deletes a column; its cards move to "No value". */
  readonly removeColumn: (column: string) => void;
  /** Adds a note to the view (L-6, B-6) and returns its path, or null when it failed. */
  readonly newRow: (column: string | null) => Promise<string | null>;
}

export interface Loaded {
  readonly target: ViewTarget;
  readonly data: ViewData;
}

export interface PanelWidth {
  /** The width the user dragged to, or null for the default from `--card-panel-width`. */
  readonly width: number | null;
  /** Put on the panel's left edge; dragging it sets the width. */
  readonly startResize: (event: PointerEvent<HTMLElement>) => void;
}

export interface ViewsContextValue {
  /** Every saved view, sorted by name. Views inside notes are left out. */
  readonly views: readonly ViewDefinition[];
  readonly refreshViews: () => Promise<void>;
  /** Creates a view and returns it, or null when it failed (the error is shown). */
  readonly createView: (name: string, kind: ViewKind, source: ViewSource) => Promise<ViewDefinition | null>;
}

/** Where a dragged card was dropped: before `beforeKey`, or at the end when null. */
export interface CardDrop {
  readonly cardKey: string;
  readonly toColumn: string;
  readonly beforeKey: string | null;
}

/** A cell in the list table. Column 0 is the title. */
export interface CellPosition {
  readonly row: number;
  readonly column: number;
}

/** What a list or board shows: a saved view over notes, or a database inside a note. */
export type ViewTarget =
  | { readonly kind: 'saved'; readonly id: string }
  | { readonly kind: 'database'; readonly file: string };
