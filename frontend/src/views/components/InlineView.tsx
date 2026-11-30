import { useMemo } from 'react';
import { useOpenView } from '../hooks/useOpenView.ts';
import { databaseFile, type ViewTarget } from '../logic/viewTarget.ts';
import { BoardView } from './board/BoardView.tsx';
import type { CardPageRenderer } from './CardPanel.tsx';
import { ListView } from './list/ListView.tsx';
import { ViewOptions } from './ViewOptions.tsx';

interface InlineViewProps {
  /** The note holding the ```` ```view ```` block. */
  readonly notePath: string;
  /** The database folder named in the block, next to the note file. */
  readonly folder: string;
  readonly onOpenNote: (path: string) => void;
  /** Draws a card's note in the side panel, from the editor feature. */
  readonly renderCardPage: CardPageRenderer;
}

/** A list or board shown inside a note, from a ```` ```view ```` block. Its rows live in one `database.json`. */
export function InlineView({ notePath, folder, onOpenNote, renderCardPage }: InlineViewProps) {
  const target = useMemo<ViewTarget>(() => ({ kind: 'database', file: databaseFile(notePath, folder) }), [notePath, folder]);
  const view = useOpenView(target);
  const { data } = view;
  if (data === null) return <p className="m-0 py-4 text-ink-secondary">Loading view…</p>;

  const { definition, content } = data;
  return (
    <section className="flex flex-col min-w-0 py-4 max-h-(--inline-view-max-height)" aria-label={definition.name}>
      <header className="flex items-center gap-1 mb-3">
        <h3 className="flex-1 m-0 truncate text-lg font-semibold tracking-tight">{definition.name}</h3>
        <ViewOptions view={view} data={data} />
      </header>
      {content.type === 'list' ? (
        <ListView view={view} data={data} groups={content.groups} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />
      ) : (
        <BoardView view={view} data={data} columns={content.columns} onOpenNote={onOpenNote} renderCardPage={renderCardPage} />
      )}
    </section>
  );
}
