// Where a note or folder dragged in the sidebar may be dropped.

/** What is being dragged: its folder (`Plan` for `Plan/main.md`) and where that folder sits now. */
export interface DraggedItem {
  readonly root: string;
  /** The folder holding it, or null at the vault root. */
  readonly location: string | null;
}

/**
 * True when moving the item into `folder` (null for the vault root) changes something:
 * not where it already is, and never into itself or a folder inside it.
 */
export function canDropInto(item: DraggedItem, folder: string | null): boolean {
  if (folder === item.location) return false;
  if (folder === null) return true;
  return folder !== item.root && !folder.startsWith(`${item.root}/`);
}
