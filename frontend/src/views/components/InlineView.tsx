import { useMemo, useState } from 'react';
import { Icon, styles } from '../../shared/ui/index.ts';
import { useOpenView } from '../hooks/useOpenView.ts';
import { rowCount } from '../logic/values.ts';
import { databaseFile, type ViewTarget } from '../logic/viewTarget.ts';
import { BoardView } from './board/BoardView.tsx';
import { ListView } from './list/ListView.tsx';
import { ViewSettings } from '../components/settings/ViewSettings.tsx';

interface InlineViewProps {
  /** The note holding the ```` ```view ```` block. */
  readonly notePath: string;
  /** The database folder named in the block, next to the note file. */
  readonly folder: string;
  readonly onOpenNote: (path: string) => void;
  readonly onOpenView: (target: ViewTarget) => void;
}

/** A list or board shown inside a note, from a ```` ```view ```` block. Its rows live in one `database.json`. */
export function InlineView({ notePath, folder, onOpenNote, onOpenView }: InlineViewProps) {
  const target = useMemo<ViewTarget>(() => ({ kind: 'database', file: databaseFile(notePath, folder) }), [notePath, folder]);
  const view = useOpenView(target);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { data } = view;
  if (data === null) return <p className="m-0 py-4 text-ink-secondary">Loading view…</p>;

  const { definition, content } = data;
  return (
    <section className="flex flex-col py-4 max-h-(--inline-view-max-height)" aria-label={definition.name}>
      <header className="flex items-center gap-2 mb-3 [&>svg]:text-ink-secondary">
        <Icon name={definition.type === 'board' ? 'board' : 'list'} />
        <h3 className="m-0 text-md font-medium">{definition.name}</h3>
        <span className="flex-1 text-ink-secondary text-sm tabular-nums">{rowCount(data.total)}</span>
        <button
          type="button"
          className={styles.button}
          aria-expanded={settingsOpen}
          onClick={() => {
            setSettingsOpen((open) => !open);
          }}
        >
          <Icon name="sliders" />
          <span>Filter and sort</span>
        </button>
        <button
          type="button"
          className={styles.button}
          onClick={() => {
            onOpenView(target);
          }}
        >
          <Icon name="expand" />
          <span>Open full page</span>
        </button>
        {content.type === 'list' && (
          <button type="button" className={styles.button} onClick={() => { void view.newRow(null); }}>
            <Icon name="plus" />
            <span>New row</span>
          </button>
        )}
      </header>
      {settingsOpen && <ViewSettings data={data} onSave={view.save} />}
      {content.type === 'list' ? (
        <ListView view={view} data={data} groups={content.groups} onOpenNote={onOpenNote} />
      ) : (
        <BoardView view={view} data={data} columns={content.columns} onOpenNote={onOpenNote} />
      )}
    </section>
  );
}
