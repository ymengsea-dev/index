import { invoke } from '../../shared/ipc/client.ts';
import type { SearchHit } from '../../shared/ipc/types.ts';

/** Rust calls for full-text search. */

export function searchNotes(query: string, limit: number): Promise<SearchHit[]> {
  return invoke('search_notes', { query, limit });
}
