import { autocompletion, type Completion } from '@codemirror/autocomplete';
import type { Extension } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { iconPath } from '../../../../shared/components/ui/iconPaths.ts';
import { slashCompletions } from './slashCompletions.ts';
import { slashGlyphs } from './slashGlyphs.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Draws the tile in front of an entry's label (CodeMirror's `addToOptions`). */
function renderGlyph(completion: Completion): Node | null {
  const glyph = slashGlyphs.get(completion);
  if (glyph === undefined) return null;
  const tile = document.createElement('span');
  tile.className = 'cm-slash-glyph';
  tile.setAttribute('aria-hidden', 'true');
  if (glyph.kind === 'text') {
    tile.textContent = glyph.text;
    return tile;
  }
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 16 16');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', iconPath(glyph.icon));
  svg.appendChild(path);
  tile.appendChild(svg);
  return tile;
}

/** The `/` menu: a borderless paper sheet with plain line icons. */
const slashMenuTheme = EditorView.theme({
  '.cm-tooltip.cm-tooltip-autocomplete': {
    padding: 'var(--space-1)',
    border: 'none',
    borderRadius: 'var(--radius-lg)',
    backgroundColor: 'var(--surface)',
    boxShadow: 'var(--shadow-popover)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': {
    minWidth: 'var(--slash-menu-width)',
    maxHeight: 'var(--slash-menu-max-height)',
    fontFamily: 'var(--font)',
    scrollPaddingBlock: 'var(--space-6)',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
    display: 'flex',
    alignItems: 'center',
    gap: 'var(--space-3)',
    height: 'calc(var(--control-height) + var(--space-1))',
    padding: '0 var(--space-3) 0 var(--space-2)',
    borderRadius: 'var(--radius-sm)',
    color: 'var(--ink)',
    fontSize: 'var(--text-base)',
    lineHeight: 'var(--line-height)',
  },
  '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: 'var(--selected)', color: 'var(--ink)' },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > completion-section': {
    display: 'block',
    padding: 'var(--space-3) var(--space-2) var(--space-1)',
    borderBottom: 'none',
    color: 'var(--ink-secondary)',
    fontSize: 'var(--text-xs)',
    fontWeight: 'var(--weight-medium)',
    opacity: '1',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul > completion-section:first-child': { paddingTop: 'var(--space-1)' },
  '.cm-completionLabel': { flex: '1' },
  '.cm-slash-glyph': {
    display: 'flex',
    flex: 'none',
    alignItems: 'center',
    justifyContent: 'center',
    width: 'var(--space-5)',
    height: 'var(--space-5)',
    color: 'var(--ink-secondary)',
    fontSize: 'var(--text-xs)',
    fontWeight: 'var(--weight-semibold)',
    letterSpacing: '-0.02em',
  },
  '.cm-slash-glyph svg': {
    width: 'var(--icon-size)',
    height: 'var(--icon-size)',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: '1.4',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  },
  'li[aria-selected] .cm-slash-glyph': { color: 'var(--accent)' },
});

/** Typing `/` opens a menu of blocks to insert (E-4). */
export const slashMenu: Extension = [
  autocompletion({
    override: [slashCompletions],
    icons: false,
    addToOptions: [{ render: renderGlyph, position: 20 }],
  }),
  slashMenuTheme,
];
