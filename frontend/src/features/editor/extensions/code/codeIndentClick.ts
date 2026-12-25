import { EditorState, StateEffect, StateField, Transaction, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { codeBlockAt } from '../../logic/codeFence.ts';
import { clickedIndent } from '../../logic/codeIndent.ts';
import { hiddenLine } from '../core/hiddenSyntax.ts';

/** Spaces added after a click on a blank code line, removed again if nothing is typed there. */
interface Padding {
  readonly from: number;
  readonly to: number;
}

const paddingAdded = StateEffect.define<Padding>();
const paddingDropped = StateEffect.define();

const padding = StateField.define<Padding | null>({
  create: () => null,
  update: (value, transaction) => {
    for (const effect of transaction.effects) {
      if (effect.is(paddingAdded)) return effect.value;
      if (effect.is(paddingDropped)) return null;
    }
    // Once something is typed, the spaces are the user's indentation.
    return transaction.docChanged ? null : value;
  },
});

function dropPadding(value: Padding): TransactionSpec {
  return {
    changes: { from: value.from, to: value.to },
    effects: paddingDropped.of(null),
    annotations: Transaction.addToHistory.of(false),
  };
}

/** Leaving the line before typing takes the spaces away, so a click never changes the note. */
const dropUnusedPadding = EditorState.transactionFilter.of((transaction) => {
  const value = transaction.startState.field(padding);
  if (value === null || transaction.docChanged || transaction.selection === undefined) return transaction;
  const line = transaction.startState.doc.lineAt(value.from);
  const head = transaction.selection.main.head;
  if (head >= line.from && head <= line.to) return transaction;
  return [transaction, { ...dropPadding(value), sequential: true }];
});

const charWidths = new Map<string, number>();

/** The width of one character in the line's font; code is monospace, so one is enough. */
function charWidth(element: HTMLElement): number {
  const font = getComputedStyle(element).font;
  const known = charWidths.get(font);
  if (known !== undefined) return known;
  const context = document.createElement('canvas').getContext('2d');
  if (context === null) return 0;
  context.font = font;
  const width = context.measureText('0').width;
  charWidths.set(font, width);
  return width;
}

function lineElement(view: EditorView, pos: number): HTMLElement | null {
  const { node } = view.domAtPos(pos);
  const element = node instanceof HTMLElement ? node : node.parentElement;
  return element?.closest<HTMLElement>('.cm-line') ?? null;
}

/** Puts the cursor where a blank code line was clicked, adding spaces up to there. */
function clickBlankCodeLine(event: MouseEvent, view: EditorView): boolean {
  if (event.button !== 0 || event.detail !== 1 || event.shiftKey || event.metaKey || event.altKey) return false;
  const pos = view.posAtCoords({ x: event.clientX, y: event.clientY });
  if (pos === null) return false;
  const { state } = view;
  const line = state.doc.lineAt(pos);
  if (line.text.trim() !== '' || codeBlockAt(state, line.from) === null || hiddenLine(state, line) !== null) return false;

  const element = lineElement(view, line.from);
  const start = view.coordsAtPos(line.from);
  const width = element === null ? 0 : charWidth(element);
  if (start === null || width === 0) return false;
  const neighbours = [state.doc.line(line.number - 1).text, state.doc.line(Math.min(line.number + 1, state.doc.lines)).text];
  const column = clickedIndent(Math.round((event.clientX - start.left) / width), neighbours);

  event.preventDefault();
  view.focus();
  const target = line.from + column;
  if (target <= line.to) {
    view.dispatch({ selection: { anchor: target }, userEvent: 'select.pointer' });
    return true;
  }
  view.dispatch({
    changes: { from: line.to, insert: ' '.repeat(target - line.to) },
    selection: { anchor: target },
    effects: paddingAdded.of({ from: line.to, to: target }),
    annotations: Transaction.addToHistory.of(false),
  });
  return true;
}

/**
 * Clicking in the indentation of a blank code line puts the cursor there, as in a code editor.
 * The spaces it needs are taken away again if the line is left empty.
 */
export const codeIndentClick = [
  padding,
  dropUnusedPadding,
  EditorView.domEventHandlers({
    mousedown: clickBlankCodeLine,
    blur: (_event, view) => {
      const value = view.state.field(padding);
      if (value !== null) view.dispatch(dropPadding(value));
    },
  }),
];
