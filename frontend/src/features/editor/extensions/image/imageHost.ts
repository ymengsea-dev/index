import { Facet } from '@codemirror/state';
import type { ImageHost } from '../../types.ts';

export const imageHost = Facet.define<ImageHost, ImageHost | null>({
  combine: (values) => values[0] ?? null,
});
