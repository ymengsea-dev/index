import { syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, type Line } from '@codemirror/state';
import { keymap, type Command } from '@codemirror/view';
import type { SyntaxNode } from '@lezer/common';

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

export function blockMark(state: EditorState, line: Line): BlockMark | null {
  const start = line.from + (line.text.length - line.text.trimStart().length);
  const node = syntaxTree(state).resolveInner(start, 1);
  if (node.from !== start || !followedBySpace(state, node.to)) return null;

  const parent = node.parent;
  if (node.name === 'HeaderMark' && parent !== null && parent.name.startsWith('ATXHeading')) {
    return { kind: 'heading', from: node.from, to: node.to + 1, level: Number(parent.name.slice('ATXHeading'.length)) };
  }
  if (node.name === 'QuoteMark') return { kind: 'quote', from: node.from, to: node.to + 1 };
  if (node.name === 'ListMark' && parent?.parent?.name === 'BulletList') return listMark(state, node, parent);
  return null;
}

function listMark(state: EditorState, mark: SyntaxNode, item: SyntaxNode): BlockMark {
  const marker = item.getChild('Task')?.getChild('TaskMarker') ?? null;
  if (marker === null || !followedBySpace(state, marker.to)) return { kind: 'bullet', from: mark.from, to: mark.to + 1 };
  const checked = state.sliceDoc(marker.from, marker.to).toLowerCase() === '[x]';
  return { kind: 'task', from: mark.from, to: marker.to + 1, markerFrom: marker.from, checked };
}

export function hiddenLine(state: EditorState, line: Line): HiddenLine | null {
  const drawn = fenceOrRule(state, line);
  if (drawn !== null) return drawn;
  return isQuoteGap(state, line) ? 'quote-gap' : null;
}

function fenceOrRule(state: EditorState, line: Line): HiddenLine | null {
  let found: HiddenLine | null = null;
  syntaxTree(state).iterate({
    from: line.from,
    to: line.to,
    enter: (node) => {
      if (found !== null) return false;
      if (node.name === 'HorizontalRule') found = 'rule';
      if (node.name !== 'FencedCode') return;
      const first = state.doc.lineAt(node.from).number;
      const last = state.doc.lineAt(node.to);
      if (line.number === first) found = 'open-fence';
      else if (line.number === last.number && /^\s*(```|~~~)/.test(last.text)) found = 'close-fence';
      return false;
    },
  });
  return found;
}

/** A blank line between a quote and the text below it. Markdown needs it; the page hides it. */
export function isQuoteGap(state: EditorState, line: Line): boolean {
  return line.number < state.doc.lines && lineAboveIsQuoted(state, line);
}

/** An empty line right under a quote line, where Markdown would carry the quote on. */
export function lineAboveIsQuoted(state: EditorState, line: Line): boolean {
  if (line.length > 0 || line.number === 1) return false;
  const above = state.doc.line(line.number - 1);
  if (above.length === 0) return false;
  return enclosingQuote(syntaxTree(state).resolveInner(above.to, -1)) !== null;
}

export function enclosingQuote(start: SyntaxNode): SyntaxNode | null {
  let node: SyntaxNode | null = start;
  while (node !== null && node.name !== 'Blockquote') node = node.parent;
  return node;
}

function followedBySpace(state: EditorState, position: number): boolean {
  return state.sliceDoc(position, position + 1) === ' ';
}

/** Where a cursor at `head` belongs, so it never sits inside syntax the page hides. */
export function placeCursor(state: EditorState, head: number, movingUp: boolean): number {
  const line = state.doc.lineAt(head);
  const mark = blockMark(state, line);
  if (mark !== null && head >= mark.from && head < mark.to) return mark.to;

  const kind = hiddenLine(state, line);
  if (kind === null) return head;
  const above = line.number > 1 ? state.doc.line(line.number - 1) : null;
  const below = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null;
  // Pass over the line in the direction the cursor was going; a fence leads into its code.
  if (kind === 'open-fence') return movingUp && above !== null ? above.to : (below?.from ?? head);
  if (movingUp || below === null) return above?.to ?? head;
  return below.from;
}

const keepCursorOutOfSyntax = EditorState.transactionFilter.of((transaction) => {
  const selection = transaction.selection;
  if (selection === undefined || selection.ranges.length > 1 || !selection.main.empty) return transaction;
  const head = selection.main.head;
  const before = transaction.startState.selection.main.head;
  const placed = placeCursor(transaction.state, head, head < before);
  if (placed === head) return transaction;
  return [transaction, { selection: EditorSelection.cursor(placed), sequential: true }];
});

/** Backspace at the start of a block's first line never merges it into a hidden line. */
const backspaceIntoHiddenLine: Command = (view) => {
  const { state } = view;
  const range = state.selection.main;
  const line = state.doc.lineAt(range.head);
  if (!range.empty || range.head !== line.from || line.number === 1) return false;

  const above = state.doc.line(line.number - 1);
  const kind = hiddenLine(state, above);
  if (kind === null) return false;
  // Removing a quote's gap joins the text onto the quote, like merging two Notion blocks.
  if (kind === 'rule' || kind === 'quote-gap') {
    view.dispatch({ changes: { from: above.from, to: line.from }, userEvent: 'delete.backward' });
    return true;
  }
  // Into a code block from below goes to its last line; at the top of one, stay put.
  if (kind === 'close-fence' && above.number > 1) {
    view.dispatch({ selection: EditorSelection.cursor(state.doc.line(above.number - 1).to) });
  }
  return true;
};

export const hiddenSyntax = [keepCursorOutOfSyntax, keymap.of([{ key: 'Backspace', run: backspaceIntoHiddenLine }])];
