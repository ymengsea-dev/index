import { useRef } from 'react';
import type { PropertyInfo, ViewDefinition, ViewRow } from '../../../../shared/ipc/index.ts';
import { Icon, styles as sharedStyles } from '../../../../shared/components/ui/index.ts';
import { UNTITLED } from '../../logic/board.ts';
import { ValueText } from '../list/PropertyCell.tsx';
import type { CardDrag } from '../../hooks/useCardDrag.ts';

const tile = 'relative flex flex-col gap-1 rounded-md bg-surface';
const titleText = 'text-base font-medium wrap-anywhere';

interface BoardCardProps {
  readonly card: ViewRow;
  readonly column: string;
  readonly definition: ViewDefinition;
  readonly properties: readonly PropertyInfo[];
  readonly drag: CardDrag;
  readonly onOpen: (card: ViewRow) => void;
  /** Archives the card's note; only cards of a board inside a note offer it. */
  readonly onDelete: ((card: ViewRow) => void) | null;
}

/** A card: a soft tile with its title and up to three properties (B-3). Drag it, or click to open. */
export function BoardCard({ card, column, definition, properties, drag, onOpen, onDelete }: BoardCardProps) {
  const shown = definition.board.cardProperties.slice(0, 3);
  const isTarget = drag.target?.column === column && drag.target.beforeKey === card.key;
  const isUntitled = card.title === UNTITLED;
  return (
    <>
      {isTarget && <DropLine />}
      <div className={`${tile} group hover:bg-[color-mix(in_srgb,var(--ink)_3%,var(--surface))] ${drag.draggingKey === card.key ? 'opacity-40' : ''}`}>
        <button
          type="button"
          className="flex flex-col items-start gap-1 py-3 pl-3 pr-8 border-0 bg-transparent text-left cursor-grab touch-none"
          data-card-key={card.key}
          onPointerDown={(event) => { drag.startPress(event, card.key); }}
          onClick={() => {
            if (!drag.endedDrag()) onOpen(card);
          }}
        >
          <span className={isUntitled ? `${titleText} text-ink-faint` : titleText}>{card.title}</span>
          {shown.map((property) => (
            <span key={property} className="max-w-full text-ink-secondary text-sm">
              <ValueText kind={properties.find((info) => info.name === property)?.kind ?? 'text'} value={card.properties[property]} />
            </span>
          ))}
        </button>
        {onDelete !== null && (
          <button
            type="button"
            className={`${sharedStyles.iconButtonShape} absolute top-2 right-2 size-6 opacity-0 group-hover:opacity-100 focus-visible:opacity-100`}
            aria-label={`Delete ${card.title}`}
            title="Delete card"
            onClick={() => { onDelete(card); }}
          >
            <Icon name="trash" />
          </button>
        )}
      </div>
    </>
  );
}

interface CardTitleEditorProps {
  readonly card: ViewRow;
  /** The new title, or null when nothing changed or the edit was cancelled. */
  readonly onDone: (title: string | null) => void;
}

/** The card's title typed in place. Enter or a click away saves; Escape cancels. */
export function CardTitleEditor({ card, onDone }: CardTitleEditorProps) {
  // Escape unmounts the input, which can still fire a blur; that blur must not save.
  const cancelled = useRef(false);
  const finish = (text: string) => {
    if (cancelled.current) return;
    const title = text.trim();
    onDone(title === '' || title === card.title ? null : title);
  };
  return (
    <div className={`${tile} p-3 outline-2 outline-accent`}>
      <input
        className={`${titleText} w-full p-0 border-0 bg-transparent text-ink [font-family:var(--font)] outline-0 placeholder:text-ink-faint`}
        aria-label="Card title"
        placeholder={UNTITLED}
        defaultValue={card.title === UNTITLED ? '' : card.title}
        // Shown because the user clicked the card or just added it.
        autoFocus
        onBlur={(event) => { finish(event.target.value); }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key !== 'Escape') return;
          cancelled.current = true;
          onDone(null);
        }}
      />
    </div>
  );
}

export function DropLine() {
  return <div className="h-0.5 rounded-sm bg-accent" aria-hidden="true" />;
}
