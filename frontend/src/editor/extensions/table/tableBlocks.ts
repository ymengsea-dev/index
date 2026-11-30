import { syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { StateField, type EditorState, type Line, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { cellAt } from '../../logic/tableCells.ts';
import { isMetaLine } from '../../logic/tableMeta.ts';
import { cellToolbar } from './cellToolbar.ts';
import { focusCell, moveBelow } from './tableEdits.ts';
import { TableWidget } from './tableWidget.ts';

/**
 * When the editor's cursor lands in a table's text (arrow keys, the `/Table` entry, undo),
 * the caret moves into the matching cell, since the text itself is hidden.
 * Defined before the field, which reads it as soon as it is created.
 */
const cursorIntoCell = ViewPlugin.define(() => ({
  update(update: ViewUpdate) {
    if (!update.selectionSet || !update.view.hasFocus) return;
    const { main } = update.state.selection;
    if (!main.empty) return;

    const { doc } = update.state;
    // The comment line above a table is hidden in it too, so it counts as the header.
    const cursorLine = doc.lineAt(main.head);
    const onMetaLine = isMetaLine(cursorLine.text) && cursorLine.number < doc.lines;
    const head = onMetaLine ? doc.line(cursorLine.number + 1).from : main.head;
    const table = tableAround(update.state, head);
    if (table === null) return;
    const line = doc.lineAt(head);
    const lineIndex = line.number - doc.lineAt(table.from).number;
    const place = cellAt(line.text, lineIndex, head - line.from);
    const tableStart = withMetaLine(update.state, doc.lineAt(table.from)).from;
    // Focus can't move while the view is updating.
    queueMicrotask(() => { focusCell(update.view, tableStart, place); });
  },
}));

/**
 * Shows every Markdown table as a table whose cells are typed in directly, like Notion (E-1).
 * The Markdown never shows; each edit rewrites the table's lines.
 * Block widgets must come from a state field.
 */
export const tableBlocks = StateField.define<DecorationSet>({
  create: (state) => buildTables(state),
  update: (decorations, transaction) => {
    const treeChanged = syntaxTree(transaction.startState) !== syntaxTree(transaction.state);
    return transaction.docChanged || treeChanged ? buildTables(transaction.state) : decorations;
  },
  provide: (field) => [
    EditorView.decorations.from(field),
    cursorIntoCell,
    cellToolbar,
    EditorView.domEventHandlers({ mousedown: (event, view) => writeBelowLastTable(event, view) }),
  ],
});

/** A click below the note's last line, when that line ends a table, starts a line under it. */
function writeBelowLastTable(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0) return false;
  const { doc } = view.state;
  if (tableAround(view.state, doc.length) === null) return false;
  const tableBottom = view.documentTop + view.lineBlockAt(doc.length).bottom;
  if (event.clientY <= tableBottom) return false;

  event.preventDefault();
  moveBelow(view, doc.lines);
  view.focus();
  return true;
}

function buildTables(state: EditorState): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  syntaxTree(state).iterate({
    enter: (node) => {
      if (node.name !== 'Table') return;
      const first = withMetaLine(state, state.doc.lineAt(node.from));
      const last = state.doc.lineAt(node.to);
      const widget = new TableWidget(state.sliceDoc(first.from, last.to));
      decorations.push(Decoration.replace({ widget, block: true }).range(first.from, last.to));
      return false;
    },
  });
  return Decoration.set(decorations, true);
}

/** The table holding `position`, from the start of its first line to the end of its last. */
function tableAround(state: EditorState, position: number): { from: number; to: number } | null {
  // Look on both sides, so a cursor at the table's very start or end still counts.
  for (const side of [1, -1] as const) {
    let node: SyntaxNode | null = syntaxTree(state).resolveInner(position, side);
    while (node !== null && node.name !== 'Table') node = node.parent;
    if (node !== null) return { from: state.doc.lineAt(node.from).from, to: state.doc.lineAt(node.to).to };
  }
  return null;
}

/** The table's first line, or the comment line right above it when it has one. */
function withMetaLine(state: EditorState, firstLine: Line): Line {
  if (firstLine.number === 1) return firstLine;
  const above = state.doc.line(firstLine.number - 1);
  return isMetaLine(above.text) ? above : firstLine;
}
