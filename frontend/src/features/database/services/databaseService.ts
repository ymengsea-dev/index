import { invoke, type ViewKind } from '../../../shared/ipc/index.ts';

/**
 * Rust calls for lists and boards inside notes. Once made, a database opens and
 * changes through `viewsService.ts`, with its `database.json` path as the view id.
 */

/** Makes `<note>/Board/database.json` and returns the folder name for the ```` ```view ```` block. */
export function createDatabase(notePath: string, kind: ViewKind): Promise<string> {
  return invoke('database_create', { notePath, kind });
}
