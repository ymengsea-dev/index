import { syntaxTree } from '@codemirror/language';
import { EditorSelection, Prec, type EditorState, type Range } from '@codemirror/state';
import { Decoration, EditorView, keymap, ViewPlugin, type Command, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import { codeBlockAt, fenceLabel } from '../../utils/codeFence.ts';
import { CopyButton, LanguagePicker } from './codeBlockWidgets.ts';
import { codeIndentClick } from './codeIndentClick.ts';
import { hiddenLine } from '../core/hiddenSyntax.ts';

const headLine = Decoration.line({ class: 'cm-code-fence cm-code-head' });
const closingFenceLine = Decoration.line({ class: 'cm-code-fence cm-code-fence-end' });
const hidden = Decoration.replace({});

class CodeBlocks {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
  }

  update(update: ViewUpdate) {
    const treeChanged = syntaxTree(update.startState) !== syntaxTree(update.state);
    if (update.docChanged || update.viewportChanged || treeChanged) {
      this.decorations = buildDecorations(update.view);
    }
  }
}

const codeBlockDecorations = ViewPlugin.fromClass(CodeBlocks, {
  decorations: (plugin) => plugin.decorations,
  // The fence text is replaced, so the cursor steps over it as one piece.
  provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.decorations ?? Decoration.none),
});

function buildDecorations(view: EditorView): DecorationSet {
  const decorations: Range<Decoration>[] = [];
  const seenBlocks = new Set<number>();

  for (const { from, to } of view.visibleRanges) {
    syntaxTree(view.state).iterate({
      from,
      to,
      enter: (node) => {
        if (node.name !== 'FencedCode') return;
        // A block can span two visible ranges; decorate it once.
        if (!seenBlocks.has(node.from)) {
          seenBlocks.add(node.from);
          decorations.push(...decorateBlock(view.state, node.from, node.to));
        }
        return false;
      },
    });
  }
  return Decoration.set(decorations, true);
}

function decorateBlock(state: EditorState, from: number, to: number): Range<Decoration>[] {
  const doc = state.doc;
  const first = doc.lineAt(from);
  const last = doc.lineAt(to);
  const hasClosingFence = last.number > first.number && /^\s*(```|~~~)/.test(last.text);
  const lastCodeLine = hasClosingFence ? last.number - 1 : last.number;

  const label = fenceLabel(first.text.replace(/^\s*(```+|~~~+)/, ''));
  const picker = Decoration.replace({ widget: new LanguagePicker(label) });
  const ranges: Range<Decoration>[] = [headLine.range(first.from), picker.range(first.from, first.to)];
  for (let number = first.number + 1; number <= lastCodeLine; number++) {
    const line = doc.line(number);
    const codeLine = Decoration.line({ class: 'cm-code-line', attributes: { 'data-line': String(number - first.number) } });
    ranges.push(codeLine.range(line.from));
  }
  if (hasClosingFence) ranges.push(closingFenceLine.range(last.from), hidden.range(last.from, last.to));

  const code = lastCodeLine > first.number ? doc.sliceString(doc.line(first.number + 1).from, doc.line(lastCodeLine).to) : '';
  ranges.push(Decoration.widget({ widget: new CopyButton(code), side: 1 }).range(first.to));
  return ranges;
}

/** True when the note ends in a line the cursor can't reach, such as a closing fence. */
function endsInHiddenLine(state: EditorState): boolean {
  return hiddenLine(state, state.doc.line(state.doc.lines)) !== null;
}

function addLineAtEnd(view: EditorView) {
  const end = view.state.doc.length;
  view.dispatch({ changes: { from: end, insert: '\n' }, selection: { anchor: end + 1 }, scrollIntoView: true, userEvent: 'input' });
}

/** ↓ on the last line of a block that ends the note makes a new line under it. */
const leaveLastBlock: Command = (view) => {
  const { state } = view;
  const range = state.selection.main;
  const line = state.doc.lineAt(range.head);
  if (!range.empty || line.number !== state.doc.lines - 1 || !endsInHiddenLine(state)) return false;
  // On a wrapped line, ↓ first moves through its own rows.
  if (state.doc.lineAt(view.moveVertically(range, true).head).number === line.number) return false;
  addLineAtEnd(view);
  return true;
};

/** True when line `number` holds code of the block that starts at `blockFrom` (not a fence). */
function isCodeLineOf(state: EditorState, blockFrom: number, number: number): boolean {
  if (number < 1 || number > state.doc.lines) return false;
  const line = state.doc.line(number);
  const block = codeBlockAt(state, line.from);
  return block !== null && block.from === blockFrom && hiddenLine(state, line) === null;
}

/**
 * ↑ and ↓ inside a code block go to the next code line. CodeMirror moves by pixels, and code
 * lines are shorter than text lines, so near a fence it could land outside the block.
 */
function moveInCode(forward: boolean): Command {
  return (view) => {
    const { state } = view;
    const range = state.selection.main;
    const block = range.empty ? codeBlockAt(state, range.head) : null;
    if (block === null) return false;
    const line = state.doc.lineAt(range.head);
    const target = line.number + (forward ? 1 : -1);
    if (!isCodeLineOf(state, block.from, target)) return false;

    // A wrapped line moves through its own rows first; let CodeMirror do that.
    const moved = state.doc.lineAt(view.moveVertically(range, forward).head).number;
    if (moved === line.number || moved === target) return false;
    const next = state.doc.line(target);
    const column = Math.min(range.head - line.from, next.length);
    view.dispatch({ selection: EditorSelection.cursor(next.from + column), scrollIntoView: true, userEvent: 'select' });
    return true;
  };
}

/** A click under a block that ends the note makes a new line there to write on. */
const clickBelowLastBlock = EditorView.domEventHandlers({
  mousedown: (event, view) => {
    // Only the empty space at the bottom of the page; widgets handle their own clicks.
    if (event.target !== view.contentDOM || !endsInHiddenLine(view.state)) return false;
    const lastLine = view.lineBlockAt(view.state.doc.length);
    if (event.clientY <= view.documentTop + lastLine.bottom) return false;
    event.preventDefault();
    view.focus();
    addLineAtEnd(view);
    return true;
  },
});

/**
 * Code blocks (E-2): numbered lines, a language menu in place of the opening fence and a
 * Copy button. The ``` fences never show, so a block at the end of a note can be left with ↓ or a click.
 */
export const codeBlocks = [
  codeBlockDecorations,
  // Ahead of the default keymap, which moves the cursor by pixels.
  Prec.high(
    keymap.of([
      { key: 'ArrowUp', run: moveInCode(false) },
      { key: 'ArrowDown', run: moveInCode(true) },
      { key: 'ArrowDown', run: leaveLastBlock },
    ]),
  ),
  clickBelowLastBlock,
  codeIndentClick,
];
