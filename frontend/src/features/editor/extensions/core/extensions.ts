import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { bracketMatching, foldKeymap, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  crosshairCursor,
  drawSelection,
  dropCursor,
  EditorView,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import { codeBlocks } from '../code/codeBlocks.ts';
import { codeLanguages } from '../code/codeLanguages.ts';
import { codeRun, codeRunHost, runCodeAtCursor, type CodeRunHost } from '../code/codeRun.ts';
import { frontMatter } from './frontMatter.ts';
import { hiddenSyntax } from './hiddenSyntax.ts';
import { highlightSyntax } from '../format/highlightSyntax.ts';
import { imageBlocks } from '../image/imageBlocks.ts';
import { imageHost, type ImageHost } from '../image/imageHost.ts';
import { inlineViewHost, inlineViews, type InlineViewHost } from '../../../database/extensions/inlineViews.ts';
import { livePreview } from './livePreview.ts';
import { noteContext, type NoteContext } from './noteContext.ts';
import { noteToolbar } from '../format/noteToolbar.ts';
import { quoteExit } from './quoteExit.ts';
import { slashMenu } from '../slash/slashMenu.ts';
import { tableBlocks } from '../table/tableBlocks.ts';
import { editorTheme, highlightStyle } from './theme.ts';

/** Holds the line-number gutter so the setting can change without rebuilding the editor. */
export const lineNumbersSlot = new Compartment();

export function lineNumbersExtension(show: boolean): Extension {
  return show ? lineNumbers() : [];
}

/** Holds the code runner, which arrives after the editor opens and changes with the runners. */
export const codeRunSlot = new Compartment();

export function codeRunExtension(host: CodeRunHost | null): Extension {
  return host === null ? [] : codeRunHost.of(host);
}

interface EditorOptions {
  readonly context: NoteContext;
  readonly showLineNumbers: boolean;
  readonly codeRunner: CodeRunHost | null;
  /** Created once per note, so it never needs to change. */
  readonly inlineViewHost: InlineViewHost;
  readonly imageHost: ImageHost;
  readonly onSave: () => void;
}

/** Everything the note editor needs (E-1 to E-4, E-11). Order matters: earlier keymaps win. */
export function editorExtensions(options: EditorOptions): Extension[] {
  const { context, showLineNumbers, codeRunner, onSave } = options;
  return [
    noteContext.of(context),
    inlineViewHost.of(options.inlineViewHost),
    imageHost.of(options.imageHost),
    lineNumbersSlot.of(lineNumbersExtension(showLineNumbers)),
    codeRunSlot.of(codeRunExtension(codeRunner)),
    history(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    rectangularSelection(),
    crosshairCursor(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    highlightSelectionMatches(),
    search({ top: true }),
    keymap.of([
      { key: 'Mod-s', run: () => { onSave(); return true; } },
      // Before the default keymap, where ⌘↩ inserts a blank line.
      { key: 'Mod-Enter', run: runCodeAtCursor },
      indentWithTab,
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...searchKeymap,
      ...historyKeymap,
      ...foldKeymap,
    ]),
    markdown({ base: markdownLanguage, codeLanguages, extensions: [frontMatter, highlightSyntax] }),
    syntaxHighlighting(highlightStyle),
    codeBlocks,
    codeRun,
    livePreview,
    imageBlocks,
    hiddenSyntax,
    quoteExit,
    tableBlocks,
    noteToolbar,
    inlineViews,
    slashMenu,
    EditorView.lineWrapping,
    editorTheme,
  ];
}
