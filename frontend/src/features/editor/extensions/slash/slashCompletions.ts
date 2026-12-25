import type { Completion, CompletionContext, CompletionResult, CompletionSection } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { EditorSelection, type EditorState } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { IMAGE_SLASH_ITEM, SLASH_ITEMS, VIEW_SLASH_ITEMS, type BlankLineBefore, type SlashGlyph, type SlashItem } from '../../logic/slashItems.ts';
import { viewFence } from '../../../database/index.ts';
import { imageHost } from '../image/imageHost.ts';
import { inlineViewHost } from '../../../database/extensions/inlineViews.ts';
import { slashGlyphs } from './slashGlyphs.ts';

/** `/` at the start of a line or after a space, plus whatever was typed after it. */
const SLASH_TRIGGER = /(?:^|\s)\/(\w*)$/;

const BASIC: CompletionSection = { name: 'Basic blocks', rank: 0 };
const MEDIA: CompletionSection = { name: 'Media', rank: 1 };
const VIEWS: CompletionSection = { name: 'Views', rank: 2 };

/** The `/` menu's entries for the text before the cursor (E-4). */
export function slashCompletions(context: CompletionContext): CompletionResult | null {
  const line = context.state.doc.lineAt(context.pos);
  const before = line.text.slice(0, context.pos - line.from);
  const match = SLASH_TRIGGER.exec(before);
  if (match === null) return null;

  const typed = match[1] ?? '';
  const options = [...SLASH_ITEMS.map((item) => toCompletion(item)), ...imageCompletions(context), ...viewCompletions(context)];
  // The range starts at the `/`, so CodeMirror's own filter would match "/" against the
  // labels and hide every item. Filter here by what was typed after the `/` instead.
  return {
    from: context.pos - typed.length - 1,
    options: options.filter((option) => matchesTyped(option.label, typed)),
    filter: false,
  };
}

/** "/head" finds "Heading 1"; "/list" finds "Bulleted list". Case doesn't matter. */
function matchesTyped(label: string, typed: string): boolean {
  return label.toLowerCase().includes(typed.toLowerCase());
}

function toCompletion(item: SlashItem): Completion {
  return withGlyph(item.glyph, {
    label: item.label,
    section: BASIC,
    apply: (view, _completion, from, to) => {
      insertItem(view, item, from, to);
    },
  });
}

function withGlyph(glyph: SlashGlyph, completion: Completion): Completion {
  slashGlyphs.set(completion, glyph);
  return completion;
}

/** `/Image`, when the editor can add files. */
function imageCompletions(context: CompletionContext): Completion[] {
  const host = context.state.facet(imageHost);
  if (host === null) return [];
  const image = withGlyph(IMAGE_SLASH_ITEM.glyph, {
    label: IMAGE_SLASH_ITEM.label,
    section: MEDIA,
    apply: (view: EditorView, _completion: Completion, from: number, to: number) => {
      // The image ends its line, so the cursor lands below it and the preview shows at once.
      const addImageLine = async () => {
        const markdown = await host.add();
        return markdown === null ? null : `${markdown}\n`;
      };
      void insertLater(view, from, to, 'never', addImageLine);
    },
  });
  return [image];
}

/** `/List view` and `/Board view`, when the editor can make views. */
function viewCompletions(context: CompletionContext): Completion[] {
  const host = context.state.facet(inlineViewHost);
  if (host === null) return [];
  return VIEW_SLASH_ITEMS.map((item) =>
    withGlyph(item.glyph, {
      label: item.label,
      section: VIEWS,
      apply: (view: EditorView, _completion: Completion, from: number, to: number) => {
        const makeFence = async () => {
          const folder = await host.create(item.kind);
          return folder === null ? null : viewFence(folder);
        };
        void insertLater(view, from, to, 'always', makeFence);
      },
    }),
  );
}

/** Inserts text that takes a moment to make, such as a new view or a copied image. */
async function insertLater(
  view: EditorView,
  from: number,
  to: number,
  blankLineBefore: BlankLineBefore,
  makeText: () => Promise<string | null>,
) {
  const typed = view.state.sliceDoc(from, to);
  const text = await makeText();
  if (text === null || !view.dom.isConnected) return;

  // Typing meanwhile may have moved the `/` text; then insert at the cursor.
  const stillThere = view.state.sliceDoc(from, to) === typed;
  const cursor = view.state.selection.main.head;
  const block = { text, cursor: text.length, blankLineBefore };
  insertItem(view, block, stillThere ? from : cursor, stillThere ? to : cursor);
}

type InsertedText = Pick<SlashItem, 'text' | 'cursor' | 'blankLineBefore'>;

function insertItem(view: EditorView, item: InsertedText, from: number, to: number) {
  const { insert, cursor } = slashInsertion(view.state, item, from, to);
  view.dispatch({
    changes: { from, to, insert },
    selection: EditorSelection.cursor(cursor),
    userEvent: 'input.complete',
  });
}

/** The text that replaces the `/` command between `from` and `to`, and where the cursor goes. */
export function slashInsertion(state: EditorState, item: InsertedText, from: number, to: number) {
  const line = state.doc.lineAt(from);
  const startsLine = line.text.slice(0, from - line.from).trim() === '';
  const lineAbove = line.number > 1 ? state.doc.line(line.number - 1).text : '';

  // Blocks start on their own line, with an empty line above when they need one.
  let prefix = startsLine ? '' : '\n';
  const lineAboveHasText = startsLine ? lineAbove.trim() !== '' : true;
  // The text the block lands under: the line above, or this line's text before the `/`.
  const textAboveEnd = startsLine ? line.from - 1 : from;
  if (needsBlankLine(state, item.blankLineBefore, lineAboveHasText, textAboveEnd)) prefix += '\n';

  // A block at the very end gets a line after it, so the cursor can leave it.
  const atEnd = to === state.doc.length;
  const suffix = item.blankLineBefore === 'always' && atEnd && !item.text.endsWith('\n') ? '\n' : '';
  const insert = prefix + item.text + suffix;
  return { insert, cursor: from + prefix.length + item.cursor };
}

function needsBlankLine(state: EditorState, rule: BlankLineBefore, hasTextAbove: boolean, textAboveEnd: number): boolean {
  if (!hasTextAbove || rule === 'never') return false;
  if (rule === 'always') return true;
  return isInParagraph(state, textAboveEnd);
}

/** True when `pos` ends plain paragraph text, not a list item, heading or quote line. */
function isInParagraph(state: EditorState, pos: number): boolean {
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node !== null; node = node.parent) {
    if (node.name === 'Paragraph') return node.parent?.name === 'Document';
  }
  return false;
}
