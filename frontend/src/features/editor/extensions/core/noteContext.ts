import { Facet } from '@codemirror/state';
import type { NoteContext } from '../../types.ts';

export const noteContext = Facet.define<NoteContext, NoteContext | null>({
  combine: (values) => values[0] ?? null,
});
