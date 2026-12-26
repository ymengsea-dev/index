import { syntaxTree } from '@codemirror/language';
import { RangeSetBuilder, type EditorState, type Line, type Range } from '@codemirror/state';
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from '@codemirror/view';
import type { SyntaxNodeRef } from '@lezer/common';
import { assetUrl } from '../../../../shared/ipc/client.ts';
import { parseImageLine } from '../../utils/imageLine.ts';
import { resolveImagePath } from '../../utils/imagePath.ts';
import { blockMark, isQuoteGap } from './hiddenSyntax.ts';
import { noteContext } from './noteContext.ts';
import { BulletWidget, CheckboxWidget, ImageWidget, PlaceholderWidget, RuleWidget } from './widgets.ts';
import type { BlockMark } from '../../types.ts';

const hidden = Decoration.replace({});
const doneTask = Decoration.line({ class: 'cm-lp-task-done' });
const quoteLine = Decoration.line({ class: 'cm-lp-quote' });
const quoteGap = Decoration.line({ class: 'cm-lp-quote-gap' });
// Inline code only: code blocks have their own band (codeBlocks.ts).
const inlineCode = Decoration.mark({ class: 'cm-lp-inline-code' });

/** Inline marks that disappear when the cursor is on another line, such as `**`. */
const HIDDEN_MARKS = new Set(['EmphasisMark', 'StrikethroughMark', 'HighlightMark', 'LinkMark']);

class LivePreview {
  decorations: DecorationSet;
  /** The hidden block syntax, which the cursor steps over as one piece. */
  atomic: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildDecorations(view);
    this.atomic = atomicPart(this.decorations);
  }

  update(update: ViewUpdate) {
    const treeChanged = syntaxTree(update.startState) !== syntaxTree(update.state);
    if (update.docChanged || update.selectionSet || update.viewportChanged || treeChanged) {
      this.decorations = buildDecorations(update.view);
      this.atomic = atomicPart(this.decorations);
    }
  }
}

/**
 * Notion-style live preview (E-1): block syntax (`## `, `> `, `- `, `---`) never shows,
 * and inline syntax (`**`, link URLs) comes back only on the line being edited.
 */
export const livePreview = [
  ViewPlugin.fromClass(LivePreview, {
    decorations: (plugin) => plugin.decorations,
    provide: (plugin) => EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? Decoration.none),
  }),
];

function buildDecorations(view: EditorView): DecorationSet {
  const { state } = view;
  const editing = linesWithCursor(state);
  const decorations: Range<Decoration>[] = [];

  for (const { from, to } of view.visibleRanges) {
    addBlockMarks(state, from, to, decorations);
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        // Code has its own look (codeBlocks.ts), and so do tables (table/tableBlocks.ts).
        if (node.name === 'FencedCode' || node.name === 'FrontMatter' || node.name === 'Table') return false;
        if (node.name === 'Blockquote') {
          addQuoteLines(state, node, decorations);
          return;
        }
        if (node.name === 'HorizontalRule') {
          decorations.push(Decoration.replace({ widget: new RuleWidget() }).range(node.from, node.to));
          return false;
        }
        if (node.name === 'InlineCode') decorations.push(inlineCode.range(node.from, node.to));
        if (editing.has(state.doc.lineAt(node.from).number)) return;
        decorateNode(state, node, decorations);
      },
    });
  }
  return Decoration.set(decorations, true);
}

/** Hides each line's block mark and a quote's gap line, always, and shows a placeholder in an empty heading. */
function addBlockMarks(state: EditorState, from: number, to: number, decorations: Range<Decoration>[]) {
  const last = state.doc.lineAt(to).number;
  for (let number = state.doc.lineAt(from).number; number <= last; number++) {
    const line = state.doc.line(number);
    if (isQuoteGap(state, line)) decorations.push(quoteGap.range(line.from));
    const mark = blockMark(state, line);
    if (mark === null) continue;
    const widget = markWidget(mark);
    const replacement = widget === undefined ? hidden : Decoration.replace({ widget });
    decorations.push(replacement.range(mark.from, mark.to));
    if (mark.kind === 'heading' && mark.to >= line.to) {
      const placeholder = new PlaceholderWidget(`Heading ${String(mark.level)}`);
      decorations.push(Decoration.widget({ widget: placeholder, side: 1 }).range(mark.to));
    }
    if (mark.kind === 'task') addTaskStyle(mark.checked, mark.to, line, decorations);
  }
}

/** A done task reads struck through; an empty one shows "To-do". Line styles stay zero-length, so they are never atomic. */
function addTaskStyle(checked: boolean, textFrom: number, line: Line, decorations: Range<Decoration>[]) {
  if (checked) decorations.push(doneTask.range(line.from));
  if (textFrom >= line.to) {
    decorations.push(Decoration.widget({ widget: new PlaceholderWidget('To-do'), side: 1 }).range(Math.min(textFrom, line.to)));
  }
}

function markWidget(mark: BlockMark): BulletWidget | CheckboxWidget | undefined {
  if (mark.kind === 'bullet') return new BulletWidget();
  if (mark.kind === 'task') return new CheckboxWidget(mark.checked, mark.markerFrom);
  return undefined;
}

/** The replaced ranges only: line styles and placeholders are not syntax. */
function atomicPart(decorations: DecorationSet): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  const cursor = decorations.iter();
  while (cursor.value !== null) {
    if (cursor.from < cursor.to) builder.add(cursor.from, cursor.to, cursor.value);
    cursor.next();
  }
  return builder.finish();
}

function decorateNode(state: EditorState, node: SyntaxNodeRef, decorations: Range<Decoration>[]) {
  const parent = node.node.parent?.name;

  if (HIDDEN_MARKS.has(node.name)) {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'CodeMark' && parent === 'InlineCode') {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'URL' && parent === 'Link') {
    decorations.push(hidden.range(node.from, node.to));
  } else if (node.name === 'Image') {
    // An image alone on its line is a picture block (imageBlocks.ts), always shown.
    if (parseImageLine(state.doc.lineAt(node.from).text) !== null) return;
    const image = imageWidget(state, node);
    if (image !== null) decorations.push(Decoration.replace({ widget: image }).range(node.from, node.to));
  }
}

/** Builds the image preview, or null for web images and paths outside the vault. */
function imageWidget(state: EditorState, node: SyntaxNodeRef): ImageWidget | null {
  const context = state.facet(noteContext);
  const urlNode = node.node.getChild('URL');
  if (context === null || urlNode === null) return null;

  const path = resolveImagePath(context.notePath, state.sliceDoc(urlNode.from, urlNode.to));
  if (path === null) return null;
  const altMatch = /^!\[([^\]]*)\]/.exec(state.sliceDoc(node.from, node.to));
  return new ImageWidget(assetUrl(`${context.vaultRoot}/${path}`), altMatch?.[1] ?? '');
}

function addQuoteLines(state: EditorState, node: SyntaxNodeRef, decorations: Range<Decoration>[]) {
  const first = state.doc.lineAt(node.from).number;
  const last = state.doc.lineAt(node.to).number;
  for (let number = first; number <= last; number++) {
    decorations.push(quoteLine.range(state.doc.line(number).from));
  }
}

/** Every line number that holds a cursor or part of a selection. */
function linesWithCursor(state: EditorState): Set<number> {
  const lines = new Set<number>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let number = first; number <= last; number++) lines.add(number);
  }
  return lines;
}
