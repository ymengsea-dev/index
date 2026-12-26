import type { SearchHit } from '../../shared/ipc/types.ts';

export interface QuickOpenProps {
  readonly onOpenNote: (path: string) => void;
  readonly onClose: () => void;
}

export interface SearchPreviewProps {
  readonly hit: SearchHit;
  readonly terms: readonly string[];
  readonly onOpenNote: (path: string) => void;
}

/** A fuzzy match: higher scores are better; positions are the matched character indexes. */
export interface FuzzyMatch {
  readonly score: number;
  readonly positions: readonly number[];
}

export interface RankedNote {
  readonly path: string;
  readonly title: string;
  /** Matched character indexes in `title`, for highlighting. Empty if only the path matched. */
  readonly titlePositions: readonly number[];
  readonly score: number;
}
