import { syntaxTree } from '@codemirror/language';
import { EditorSelection, EditorState, Prec, type Transaction, type TransactionSpec } from '@codemirror/state';
import { keymap, type Command } from '@codemirror/view';
import { blockMark, enclosingQuote, lineAboveIsQuoted } from './hiddenSyntax.ts';

// Markdown's lazy continuation: plain text on the line right under a quote still belongs
// to the quote. So leaving a quote always puts a blank line between it and the next text;
// the page hides that line (`quote-gap` in hiddenSyntax.ts).

/** Backspace right after a quote line's hidden `> `, or Enter on an empty quote line. */
export function leaveQuote(state: EditorState, emptyLineOnly: boolean): TransactionSpec | null {
  const range = state.selection.main;
  if (state.selection.ranges.length > 1 || !range.empty) return null;
  const line = state.doc.lineAt(range.head);
  const mark = blockMark(state, line);
  if (mark === null || mark.kind !== 'quote' || range.head !== mark.to) return null;
  if (emptyLineOnly && mark.to < line.to) return null;
  // On a quote's first line there is nothing above to continue, so the default keys are fine.
  if (!quoteStartsAbove(state, mark.from, line.from)) return null;

  const cursor = line.from + state.lineBreak.length;
  return {
    changes: { from: line.from, to: mark.to, insert: state.lineBreak },
    selection: EditorSelection.cursor(cursor),
    userEvent: 'delete.backward',
  };
}

function quoteStartsAbove(state: EditorState, markFrom: number, lineFrom: number): boolean {
  const quote = enclosingQuote(syntaxTree(state).resolveInner(markFrom, 1));
  return quote !== null && quote.from < lineFrom;
}

/**
 * Typing on an empty line right under a quote (reached by a click, an arrow key or an
 * older note) adds the blank line first, so the text starts a normal paragraph.
 */
export function separateFromQuote(transaction: Transaction): TransactionSpec | null {
  if (!transaction.isUserEvent('input.type') || transaction.isUserEvent('input.type.compose')) return null;
  const insert = singleInsert(transaction);
  if (insert === null) return null;

  const state = transaction.startState;
  const line = state.doc.lineAt(insert.from);
  if (!lineAboveIsQuoted(state, line)) return null;

  const text = state.lineBreak + insert.text;
  return {
    changes: { from: insert.from, insert: text },
    selection: EditorSelection.cursor(insert.from + text.length),
    userEvent: 'input.type',
  };
}

function singleInsert(transaction: Transaction): { from: number; text: string } | null {
  let found: { from: number; text: string } | null = null;
  let count = 0;
  transaction.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    count++;
    if (fromA === toA) found = { from: fromA, text: inserted.toString() };
  });
  return count === 1 ? found : null;
}

function leaveQuoteCommand(emptyLineOnly: boolean): Command {
  return (view) => {
    const spec = leaveQuote(view.state, emptyLineOnly);
    if (spec === null) return false;
    view.dispatch(spec);
    return true;
  };
}

const typingUnderQuote = EditorState.transactionFilter.of((transaction) => separateFromQuote(transaction) ?? transaction);

/** Leaving a quote with Enter, Backspace or typing below it (E-1). */
export const quoteExit = [
  typingUnderQuote,
  // Above the Markdown keymap, whose Enter and Backspace keep the quote going.
  Prec.highest(
    keymap.of([
      { key: 'Enter', run: leaveQuoteCommand(true) },
      { key: 'Backspace', run: leaveQuoteCommand(false) },
    ]),
  ),
];
