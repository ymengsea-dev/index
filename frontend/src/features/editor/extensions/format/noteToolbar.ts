import { syntaxTree } from '@codemirror/language';
import { Prec, StateField, type ChangeSpec, type EditorState } from '@codemirror/state';
import { keymap, showTooltip, type EditorView, type Tooltip } from '@codemirror/view';
import type { Mark } from '../../logic/inlineMarks.ts';
import { isWrapped, toggleWrap } from '../../logic/textMarks.ts';
import { fillToolbar, makeToolbar, type SizeChoice, type ToolbarActions, type ToolbarState } from './selectionToolbar.ts';

const MARKERS: Record<Mark, string> = { bold: '**', italic: '*', strike: '~~', highlight: '==' };

/** Note text has no cells, so its sizes are the line's heading level; 0 is plain text. */
const LINE_SIZES: readonly SizeChoice[] = [
  { value: '0', label: 'Text', glyph: 'T', className: 'text-sm font-medium' },
  { value: '1', label: 'Heading 1', glyph: 'H1', className: 'text-xs font-semibold' },
  { value: '2', label: 'Heading 2', glyph: 'H2', className: 'text-xs font-semibold' },
  { value: '3', label: 'Heading 3', glyph: 'H3', className: 'text-xs font-semibold' },
];

/** Turns a mark on or off for the selected text, line by line. ⌘B and the bar both use it. */
export function toggleNoteMark(view: EditorView, mark: Mark): boolean {
  const { state } = view;
  const { from, to } = state.selection.main;
  if (from === to) return false;

  const first = state.doc.lineAt(from);
  const last = state.doc.lineAt(to);
  const changes: ChangeSpec[] = [];
  let firstResult = { from: from - first.from, to: to - first.from };
  let lastResult = firstResult;
  for (let number = first.number; number <= last.number; number++) {
    const line = state.doc.line(number);
    const start = Math.max(from, line.from) - line.from;
    const end = Math.min(to, line.to) - line.from;
    const result = toggleWrap(line.text, start, end, MARKERS[mark]);
    if (number === first.number) firstResult = result;
    if (number === last.number) lastResult = result;
    if (result.text !== line.text) changes.push({ from: line.from, to: line.to, insert: result.text });
  }
  const changeSet = state.changes(changes);
  // The first line starts where it did; the last one is found again through the changes.
  const anchor = first.from + firstResult.from;
  const head = changeSet.mapPos(last.from) + lastResult.to;
  view.dispatch({ changes: changeSet, selection: { anchor, head }, userEvent: 'input.format' });
  return true;
}

/** Makes every selected line plain text or a heading of `level`. */
function setLineLevel(view: EditorView, level: number) {
  const { state } = view;
  const { from, to } = state.selection.main;
  const changes: ChangeSpec[] = [];
  for (let number = state.doc.lineAt(from).number; number <= state.doc.lineAt(to).number; number++) {
    const line = state.doc.line(number);
    const text = line.text.replace(/^#{1,6}\s+/, '');
    const prefix = level === 0 ? '' : `${'#'.repeat(level)} `;
    if (prefix + text !== line.text) changes.push({ from: line.from, to: line.to, insert: prefix + text });
  }
  view.dispatch({ changes, userEvent: 'input.format' });
}

/** The bar over selected note text (shown by CodeMirror as a tooltip), and its shortcuts. */
export const noteToolbar = [
  StateField.define<readonly Tooltip[]>({
    create: (state) => toolbarTooltip(state),
    update: (tooltips, transaction) => (transaction.docChanged || transaction.selection !== undefined ? toolbarTooltip(transaction.state) : tooltips),
    provide: (field) => showTooltip.computeN([field], (state) => state.field(field)),
  }),
  Prec.high(
    keymap.of([
      { key: 'Mod-b', run: (view) => toggleNoteMark(view, 'bold') },
      { key: 'Mod-i', run: (view) => toggleNoteMark(view, 'italic') },
      { key: 'Mod-Shift-x', run: (view) => toggleNoteMark(view, 'strike') },
      { key: 'Mod-Shift-h', run: (view) => toggleNoteMark(view, 'highlight') },
    ]),
  ),
];

function toolbarTooltip(state: EditorState): Tooltip[] {
  const { main } = state.selection;
  if (main.empty || inCode(state, main.from)) return [];
  return [
    {
      pos: main.from,
      end: main.to,
      above: true,
      create: (view) => {
        const dom = makeToolbar(toolbarState(view.state), toolbarActions(view));
        dom.classList.add('cm-format-bar');
        return { dom, update: (update) => { fillToolbar(dom, toolbarState(update.state), toolbarActions(update.view)); } };
      },
    },
  ];
}

function toolbarActions(view: EditorView): ToolbarActions {
  return {
    toggle: (mark) => { toggleNoteMark(view, mark); },
    setSize: (value) => { setLineLevel(view, Number(value)); },
  };
}

/** Marks show pressed when a one-line selection sits inside them; the size is the first line's level. */
function toolbarState(state: EditorState): ToolbarState {
  const { from, to } = state.selection.main;
  const line = state.doc.lineAt(from);
  const oneLine = to <= line.to;
  const marks = new Set<Mark>();
  if (oneLine) {
    for (const mark of Object.keys(MARKERS) as Mark[]) {
      if (isWrapped(line.text, from - line.from, to - line.from, MARKERS[mark])) marks.add(mark);
    }
  }
  const level = /^(#{1,6})\s/.exec(line.text)?.[1]?.length ?? 0;
  return { marks, sizes: LINE_SIZES, size: String(level) };
}

function inCode(state: EditorState, position: number): boolean {
  for (let node = syntaxTree(state).resolveInner(position, 1); node.parent !== null; node = node.parent) {
    if (node.name === 'FencedCode' || node.name === 'InlineCode' || node.name === 'FrontMatter') return true;
  }
  return false;
}
