import { HighlightStyle } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { tags } from '@lezer/highlight';

// Coloured text is mixed toward ink so it stays readable on the paper background.
const readable = (color: string) => `color-mix(in srgb, var(${color}), var(--ink) 40%)`;
const tint = (color: string, percent: number) => `color-mix(in srgb, var(${color}) ${String(percent)}%, transparent)`;

/** Editor chrome from the design tokens. One font everywhere, except code block text (`--font-code`). */
export const editorTheme = EditorView.theme({
  '&': {
    color: 'var(--ink)',
    backgroundColor: 'transparent',
    fontSize: 'var(--editor-text-size)',
  },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--font)', lineHeight: 'var(--editor-line-height)' },
  '.cm-content': { padding: 'var(--space-4) 0 var(--space-14)', caretColor: 'var(--accent)' },
  // Text starts in line with the page title, as on a Notion page.
  '.cm-line': { paddingLeft: '0' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    backgroundColor: tint('--accent', 22),
  },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--ink-secondary)',
    fontSize: 'var(--text-sm)',
  },
  '.cm-searchMatch': { backgroundColor: tint('--mustard', 30) },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: tint('--mustard', 55) },
  '.cm-selectionMatch': { backgroundColor: tint('--slate', 18) },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': { backgroundColor: tint('--sage', 30), outline: 'none' },
  '.cm-panels': { backgroundColor: 'var(--surface)', color: 'var(--ink)' },
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--rule)' },
  '.cm-panel input, .cm-panel button, .cm-panel label': { fontFamily: 'var(--font)', fontSize: 'var(--text-sm)' },
  '.cm-textfield': { border: '1px solid var(--rule)', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--paper)' },
  '.cm-button': { backgroundImage: 'none', backgroundColor: 'var(--paper)', border: '1px solid var(--rule)', borderRadius: 'var(--radius-sm)' },
  '.cm-tooltip': { backgroundColor: 'var(--surface)', border: '1px solid var(--rule)', borderRadius: 'var(--radius-md)' },

  // Fenced code blocks (codeBlocks.ts). Each line is its own element, so the card is three
  // parts: the header (opening fence), the code lines and the closing fence.
  '.cm-code-head, .cm-code-line, .cm-code-fence-end': { backgroundColor: tint('--ink', 4) },
  '.cm-code-head': {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-1)',
    padding: 'var(--space-2) var(--space-2) var(--space-1) var(--space-3)',
    borderRadius: 'var(--radius-md) var(--radius-md) 0 0',
    lineHeight: 'var(--line-height)',
  },
  '.cm-code-line': {
    position: 'relative',
    paddingLeft: 'calc(var(--space-10) + var(--space-1))',
    paddingRight: 'var(--space-4)',
    fontFamily: 'var(--font-code)',
    fontSize: 'var(--text-sm)',
    lineHeight: 'var(--editor-line-height)',
    tabSize: '4',
  },
  // Same font and size as the code, so each number sits on its line's baseline.
  '.cm-code-line::before': {
    content: 'attr(data-line)',
    position: 'absolute',
    left: '0',
    width: 'var(--space-8)',
    textAlign: 'right',
    color: 'var(--ink-faint)',
    // No user-select here: in WebKit it stops clicks from placing the cursor on the line.
  },
  // The hidden closing fence is the card's bottom edge, with a little room under the code.
  '.cm-code-fence-end': {
    lineHeight: 'var(--space-3)',
    borderRadius: '0 0 var(--radius-md) var(--radius-md)',
  },
  // The language menu: the name and a chevron, with the real select laid invisibly on top.
  '.cm-code-language': {
    position: 'relative',
    display: 'inline-flex',
    alignItems: 'center',
    gap: 'var(--space-1)',
    padding: '0 var(--space-2)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--ink-secondary)',
    fontSize: 'var(--text-xs)',
    fontWeight: 'var(--weight-medium)',
  },
  '.cm-code-language::after': {
    content: '""',
    width: 'var(--space-1)',
    height: 'var(--space-1)',
    borderRight: '1.5px solid currentColor',
    borderBottom: '1.5px solid currentColor',
    transform: 'translateY(-25%) rotate(45deg)',
  },
  '.cm-code-language:hover, .cm-code-language:focus-within': { backgroundColor: tint('--ink', 7), color: 'var(--ink)' },
  '.cm-code-language:has(select:focus-visible)': { outline: '2px solid var(--accent)' },
  '.cm-code-language select': {
    position: 'absolute',
    inset: '0',
    width: '100%',
    opacity: '0',
    cursor: 'pointer',
  },

  // Live preview (livePreview.ts, tablePreview.ts).
  '.cm-lp-bullet': { display: 'inline-block', width: 'var(--space-5)', color: 'var(--ink-secondary)' },
  '.cm-lp-placeholder': { color: 'var(--ink-faint)', pointerEvents: 'none' },
  '.cm-lp-rule': { display: 'inline-block', width: '100%', verticalAlign: 'middle', borderTop: '1px solid var(--rule)' },
  // Tasks: a drawn box instead of the browser's own, so it matches the paper look in both themes.
  '.cm-lp-checkbox': {
    appearance: 'none',
    position: 'relative',
    boxSizing: 'border-box',
    width: 'var(--space-4)',
    height: 'var(--space-4)',
    margin: '0 var(--space-2) 0 0',
    verticalAlign: '-0.2em',
    border: '1.5px solid var(--ink-faint)',
    borderRadius: 'calc(var(--radius-sm) * 2 / 3)',
    backgroundColor: 'var(--surface)',
    cursor: 'pointer',
    transition: 'background-color 120ms ease, border-color 120ms ease',
  },
  '.cm-lp-checkbox:hover': { borderColor: 'var(--ink-secondary)', backgroundColor: tint('--ink', 4) },
  '.cm-lp-checkbox:checked': { borderColor: 'var(--accent)', backgroundColor: 'var(--accent)' },
  '.cm-lp-checkbox:focus-visible': { outline: '2px solid var(--accent)', outlineOffset: '2px' },
  // The check mark: two borders of a small box, turned 45°. It pops in when checked.
  '.cm-lp-checkbox::after': {
    content: '""',
    position: 'absolute',
    left: '50%',
    top: '45%',
    width: 'calc(var(--space-1) * 1.1)',
    height: 'calc(var(--space-2) * 1.05)',
    borderRight: '2px solid var(--on-accent)',
    borderBottom: '2px solid var(--on-accent)',
    transform: 'translate(-50%, -50%) rotate(45deg) scale(0)',
    transition: 'transform 120ms ease',
  },
  '.cm-lp-checkbox:checked::after': { transform: 'translate(-50%, -50%) rotate(45deg) scale(1)' },
  '.cm-lp-task-done': {
    color: 'var(--ink-secondary)',
    textDecoration: 'line-through',
    textDecorationColor: 'var(--ink-faint)',
  },
  '@media (prefers-reduced-motion: reduce)': {
    '.cm-lp-checkbox, .cm-lp-checkbox::after': { transition: 'none' },
  },
  '.cm-lp-quote': { borderLeft: '3px solid var(--rule)', paddingLeft: 'var(--space-3)' },
  // Picture blocks (imageBlocks.ts): a pill handle on each edge shows on hover, like Notion.
  // Block widgets space themselves with padding: CodeMirror measures a block without its
  // margins, so a margin would shift every line below it and clicks would miss.
  '.cm-image-block': { position: 'relative', width: 'fit-content', maxWidth: '100%', margin: '0', padding: 'var(--space-2) 0' },
  '.cm-image': { display: 'block', maxWidth: '100%', height: 'auto', borderRadius: 'var(--radius-md)' },
  '.cm-image-handle': {
    position: 'absolute',
    top: 'var(--space-2)',
    bottom: 'var(--space-2)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    // A wide strip to grab; the pill inside is what shows.
    width: 'var(--space-4)',
    cursor: 'ew-resize',
    opacity: '0',
    touchAction: 'none',
  },
  '.cm-image-handle-left': { left: 'var(--space-1)' },
  '.cm-image-handle-right': { right: 'var(--space-1)' },
  '.cm-image-handle::after': {
    content: '""',
    width: 'var(--space-1)',
    height: 'min(var(--space-10), 50%)',
    border: '1px solid var(--rule)',
    borderRadius: 'var(--radius-sm)',
    background: 'var(--surface)',
    boxShadow: 'var(--shadow-popover)',
  },
  '.cm-image-caption': { marginTop: 'var(--space-1)', color: 'var(--ink-secondary)', fontSize: 'var(--text-sm)' },
  '.cm-image-block:hover .cm-image-handle, .cm-image-handle:focus-visible, .cm-image-handle:active': { opacity: '1' },
  '.cm-lp-image': { display: 'block', maxWidth: '100%', margin: 'var(--space-2) 0', borderRadius: 'var(--radius-md)' },
  '.cm-lp-table-block': { padding: 'var(--space-2) 0' },
  '.cm-lp-table': { borderCollapse: 'collapse', margin: '0', cursor: 'text' },
  '.cm-lp-table th, .cm-lp-table td': {
    padding: 'var(--space-1) var(--space-3)',
    border: '1px solid var(--rule)',
    textAlign: 'left',
  },
  '.cm-lp-table th': { fontWeight: 'var(--weight-semibold)', backgroundColor: tint('--ink', 4) },
  // Copy sits at the right of the header; it is quiet so Run stays the one accent action.
  '.cm-copy-button': {
    marginLeft: 'auto',
    padding: '0 var(--space-2)',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: 'transparent',
    color: 'var(--ink-faint)',
    fontFamily: 'var(--font)',
    fontSize: 'var(--text-xs)',
    lineHeight: 'var(--line-height)',
    cursor: 'pointer',
  },
  '.cm-copy-button:hover, .cm-copy-button:focus-visible': { backgroundColor: tint('--ink', 7), color: 'var(--ink)' },
  '.cm-lp-inline-code': { padding: '0 var(--space-1)', backgroundColor: tint('--ink', 6), borderRadius: 'var(--radius-sm)' },

  // Running code (codeRun.ts, runWidgets.ts). Run is the block's one accent action.
  '.cm-run-button': {
    padding: '0 var(--space-2)',
    border: 'none',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: tint('--accent', 12),
    color: 'var(--accent)',
    fontFamily: 'var(--font)',
    fontSize: 'var(--text-xs)',
    fontWeight: 'var(--weight-semibold)',
    lineHeight: 'var(--line-height)',
    cursor: 'pointer',
  },
  '.cm-run-button:hover, .cm-run-button:focus-visible': { backgroundColor: tint('--accent', 20) },
  '.cm-run-button:disabled': { backgroundColor: tint('--ink', 6), color: 'var(--ink-secondary)', cursor: 'default' },
  '.cm-run-output': {
    padding: 'var(--space-2) var(--space-3) var(--space-3) calc(var(--space-10) + var(--space-1))',
    // A strip of paper parts the output from the card above; margins would upset CodeMirror's heights.
    borderTop: 'var(--space-1) solid var(--paper)',
    borderRadius: 'var(--radius-md)',
    backgroundColor: tint('--ink', 4),
    backgroundClip: 'padding-box',
    fontSize: 'var(--text-sm)',
    cursor: 'auto',
  },
  '.cm-run-output__bar': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 'var(--space-3)',
    color: 'var(--ink-secondary)',
    fontVariantNumeric: 'tabular-nums',
  },
  // The status text always says what happened; the colour only adds emphasis.
  '.cm-run-output__status--problem': { color: readable('--rust'), fontWeight: 'var(--weight-medium)' },
  '.cm-run-output__button': {
    padding: '0 var(--space-2)',
    border: '1px solid var(--rule)',
    borderRadius: 'var(--radius-sm)',
    backgroundColor: 'var(--surface)',
    color: 'var(--ink-secondary)',
    fontSize: 'var(--text-sm)',
    cursor: 'pointer',
  },
  '.cm-run-output__text': {
    maxHeight: 'var(--run-output-max-height)',
    margin: 'var(--space-2) 0 0',
    overflow: 'auto',
    color: 'var(--ink)',
    fontFamily: 'var(--font)',
    fontSize: 'var(--text-sm)',
    lineHeight: 'var(--line-height)',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    userSelect: 'text',
  },
  '.cm-run-output__text:empty': { display: 'none' },
  // Error output is italic as well as coloured, so it doesn't rely on colour alone.
  '.cm-run-output__stderr': { color: readable('--rust'), fontStyle: 'italic' },
  '.cm-run-output__note': { display: 'block', color: 'var(--ink-secondary)', fontStyle: 'italic' },
});

/** Syntax colours: the muted data palette, never bright system colours. */
export const highlightStyle = HighlightStyle.define([
  { tag: tags.heading1, fontSize: '1.6em', fontWeight: 'var(--weight-semibold)' },
  { tag: tags.heading2, fontSize: '1.35em', fontWeight: 'var(--weight-semibold)' },
  { tag: tags.heading3, fontSize: '1.15em', fontWeight: 'var(--weight-semibold)' },
  { tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: 'var(--weight-semibold)' },
  { tag: tags.strong, fontWeight: 'var(--weight-semibold)' },
  { tag: tags.emphasis, fontStyle: 'italic' },
  { tag: tags.strikethrough, textDecoration: 'line-through' },
  { tag: tags.link, color: readable('--slate'), textDecoration: 'underline' },
  { tag: tags.url, color: 'var(--ink-secondary)' },
  { tag: tags.quote, color: 'var(--ink-secondary)', fontStyle: 'italic' },
  { tag: [tags.processingInstruction, tags.meta, tags.contentSeparator], color: 'var(--ink-secondary)' },
  { tag: [tags.keyword, tags.controlKeyword, tags.operatorKeyword], color: readable('--rust') },
  { tag: [tags.string, tags.special(tags.string)], color: readable('--sage') },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: readable('--mustard') },
  { tag: tags.comment, color: 'var(--ink-secondary)', fontStyle: 'italic' },
  { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: readable('--slate') },
  { tag: [tags.typeName, tags.className], color: readable('--teal') },
  { tag: [tags.propertyName, tags.attributeName], color: readable('--mauve') },
]);
