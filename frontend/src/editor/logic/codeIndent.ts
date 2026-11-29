/** How many spaces one indent step adds in a code block, as the Tab key does. */
export const INDENT_WIDTH = 2;

/** The number of spaces or tabs a line starts with. */
export function indentOf(text: string): number {
  return text.length - text.trimStart().length;
}

/**
 * The column a click on a blank code line puts the cursor at: where it was clicked, but no
 * deeper than one step past the lines around it, so a stray click can't add a run of spaces.
 */
export function clickedIndent(clickedColumn: number, neighbours: readonly string[]): number {
  const deepest = Math.max(0, ...neighbours.map(indentOf));
  return Math.max(0, Math.min(clickedColumn, deepest + INDENT_WIDTH));
}
