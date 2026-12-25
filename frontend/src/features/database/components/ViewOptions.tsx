import { useEffect, useRef, useState } from 'react';
import type { ViewData } from '../../../shared/ipc/index.ts';
import { Icon, styles } from '../../../shared/components/ui/index.ts';
import type { OpenView } from '../hooks/useOpenView.ts';
import { ColumnSettings } from './board/ColumnSettings.tsx';
import * as viewStyles from './styles.ts';

interface ViewOptionsProps {
  readonly view: OpenView;
  readonly data: ViewData;
}

const heading = 'm-0 text-ink-secondary text-sm font-medium';

/** One icon button that holds the view's name and its board columns. */
export function ViewOptions({ view, data }: ViewOptionsProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const { definition, content } = data;

  useEffect(() => {
    if (!open) return;
    function onMouseDown(event: MouseEvent) {
      if (!(event.target instanceof Node) || root.current?.contains(event.target) !== true) setOpen(false);
    }
    window.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('mousedown', onMouseDown);
    };
  }, [open]);

  return (
    <div
      className="relative inline-flex"
      ref={root}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.stopPropagation();
        setOpen(false);
      }}
    >
      <button
        type="button"
        className={styles.iconButton}
        aria-label="View options"
        title="View options"
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <Icon name="sliders" />
      </button>
      {open && (
        <div
          className="absolute z-5 top-[calc(100%+var(--space-1))] right-0 flex flex-col gap-4 w-(--view-options-width) max-h-(--inline-view-max-height) p-4 overflow-auto border border-rule rounded-md bg-surface"
          role="dialog"
          aria-label="View options"
        >
          <section className="flex flex-col gap-2">
            <h3 className={heading}>Name</h3>
            <input
              key={definition.name}
              className={viewStyles.input}
              aria-label="View name"
              defaultValue={definition.name}
              onBlur={(event) => {
                const name = event.target.value.trim();
                if (name === '' || name === definition.name) event.target.value = definition.name;
                else view.save({ ...definition, name });
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur();
              }}
            />
          </section>
          {content.type === 'board' && definition.board.groupBy !== null && (
            <section className="flex flex-col gap-2">
              <h3 className={heading}>Columns</h3>
              <ColumnSettings view={view} definition={definition} columns={content.columns} />
            </section>
          )}
        </div>
      )}
    </div>
  );
}
