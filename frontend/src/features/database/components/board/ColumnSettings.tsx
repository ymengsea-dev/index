import type { SyntheticEvent } from 'react';
import type { BoardColumn, ViewDefinition } from '../../../../shared/ipc/index.ts';
import { Icon, styles as sharedStyles } from '../../../../shared/components/ui/index.ts';
import { NO_VALUE, savedColumnNames } from '../../logic/board.ts';
import type { OpenView } from '../../hooks/useOpenView.ts';
import * as styles from '../styles.ts';

interface ColumnSettingsProps {
  readonly view: OpenView;
  readonly definition: ViewDefinition;
  readonly columns: readonly BoardColumn[];
}

/** Every board column with a name to edit and a remove button, then a way to add one (B-6). */
export function ColumnSettings({ view, definition, columns }: ColumnSettingsProps) {
  const named = columns.filter((column) => column.value !== NO_VALUE);
  const showColumn = (value: string) => {
    view.save({ ...definition, board: { ...definition.board, hidden: definition.board.hidden.filter((hidden) => hidden !== value) } });
  };

  return (
    <div className="flex flex-col gap-1">
      {named.map((column) => (
        <div key={column.value} className={styles.line}>
          <input
            className={`${styles.input} flex-1`}
            aria-label={`Name of column ${column.value}`}
            defaultValue={column.value}
            onBlur={(event) => {
              const name = event.target.value.trim();
              if (name === '' || name === column.value) event.target.value = column.value;
              else view.renameColumn(column.value, name);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') event.currentTarget.blur();
            }}
          />
          {column.hidden && (
            <button type="button" className={sharedStyles.quietButton} onClick={() => { showColumn(column.value); }}>
              Show
            </button>
          )}
          <button
            type="button"
            className={sharedStyles.iconButton}
            aria-label={`Remove column ${column.value}`}
            title={column.cards.length > 0 ? 'Remove column. Its cards move to No value.' : 'Remove column'}
            onClick={() => { view.removeColumn(column.value); }}
          >
            <Icon name="trash" />
          </button>
        </div>
      ))}
      <AddColumn
        existing={columns.map((column) => column.value)}
        onAdd={(name) => { view.save({ ...definition, board: { ...definition.board, columns: [...savedColumnNames(columns), name] } }); }}
      />
    </div>
  );
}

function AddColumn({ existing, onAdd }: { existing: readonly string[]; onAdd: (name: string) => void }) {
  return (
    <form
      className={`${styles.line} mt-1`}
      onSubmit={(event: SyntheticEvent<HTMLFormElement>) => {
        event.preventDefault();
        const form = event.currentTarget;
        const input = form.elements.namedItem('column');
        const name = input instanceof HTMLInputElement ? input.value.trim() : '';
        if (name === '' || existing.includes(name)) return;
        onAdd(name);
        form.reset();
      }}
    >
      <input name="column" className={`${styles.input} flex-1`} aria-label="New column name" placeholder="New column" />
      <button type="submit" className={sharedStyles.button}>
        <Icon name="plus" />
        <span>Add</span>
      </button>
    </form>
  );
}
