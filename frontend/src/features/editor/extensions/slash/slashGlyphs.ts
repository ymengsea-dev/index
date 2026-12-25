import type { Completion } from '@codemirror/autocomplete';
import type { SlashGlyph } from '../../logic/slashItems.ts';

/** Each `/` menu entry's tile, kept beside the completion so `Completion` needs no extra field. */
export const slashGlyphs = new WeakMap<Completion, SlashGlyph>();
