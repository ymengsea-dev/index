import type { ReactNode } from 'react';
import { commentItem, commentTime, COMMENTS_KEY, parseComment } from '../logic/cardComments.ts';
import { readFrontMatterList, readFrontMatterValue, setFrontMatterList, setFrontMatterValue, yamlText } from '../logic/frontMatterText.ts';

const AUTHOR_KEY = 'author';

/** What a board card's page shows under its title. */
export interface CardFields {
  /** The front matter key whose value is the card's column or group, such as `status`; null hides Status. */
  readonly statusKey: string | null;
  /** Every column; the value `''` is "No value". */
  readonly statusOptions: readonly { readonly value: string; readonly label: string }[];
}

interface CardPropertiesProps {
  readonly fields: CardFields;
  readonly frontMatter: string;
  /** Saves new front matter through the open editor, like typing. */
  readonly onChange: (frontMatter: string) => void;
}

const field =
  'w-full min-w-0 h-(--control-height) px-2 border-0 rounded-sm bg-transparent text-ink text-base [font-family:var(--font)] hover:bg-hover focus-visible:bg-hover focus-visible:outline-0 placeholder:text-ink-faint';

/** Status, author and comments of a board card or list row, kept in its front matter. */
export function CardProperties({ fields, frontMatter, onChange }: CardPropertiesProps) {
  const { statusKey } = fields;
  const status = statusKey === null ? '' : (readFrontMatterValue(frontMatter, statusKey) ?? '');
  const author = readFrontMatterValue(frontMatter, AUTHOR_KEY) ?? '';
  const comments = readFrontMatterList(frontMatter, COMMENTS_KEY);
  // A value typed by hand that is no column yet still shows as chosen.
  const options = fields.statusOptions.some((option) => option.value === status)
    ? fields.statusOptions
    : [...fields.statusOptions, { value: status, label: status }];

  function setText(key: string, value: string) {
    const text = value.trim();
    onChange(setFrontMatterValue(frontMatter, key, text === '' ? null : yamlText(text)));
  }

  function addComment(text: string) {
    const item = commentItem({ at: commentTime(new Date()), text });
    onChange(setFrontMatterList(frontMatter, COMMENTS_KEY, [...comments, item]));
  }

  return (
    <section className="flex flex-col gap-1 pb-6 mb-2 border-b border-rule" aria-label="Card details">
      {statusKey !== null && (
        <Row label="Status">
          <select
            className={field}
            aria-label="Status"
            value={status}
            onChange={(event) => { setText(statusKey, event.target.value); }}
          >
            {options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Row>
      )}
      <Row label="Author">
        <input
          key={author}
          className={field}
          aria-label="Author"
          placeholder="Empty"
          defaultValue={author}
          onBlur={(event) => {
            if (event.target.value.trim() !== author) setText(AUTHOR_KEY, event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') event.currentTarget.blur();
          }}
        />
      </Row>
      <Row label="Comments">
        <div className="flex flex-col gap-2 w-full min-w-0">
          {comments.map((item, index) => {
            const comment = parseComment(item);
            return (
              <p key={`${String(index)}-${item}`} className="flex flex-col m-0 px-2">
                {comment.at !== '' && <span className="text-ink-faint text-sm tabular-nums">{comment.at}</span>}
                <span className="wrap-anywhere">{comment.text}</span>
              </p>
            );
          })}
          <input
            className={field}
            aria-label="Add a comment"
            placeholder="Add a comment…"
            onKeyDown={(event) => {
              // Enter that ends an input-method composition (Japanese, Chinese) is not a send.
              if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
              const text = event.currentTarget.value.trim();
              if (text === '') return;
              addComment(text);
              event.currentTarget.value = '';
            }}
          />
        </div>
      </Row>
    </section>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2">
      <span className="flex-none w-(--card-label-width) leading-(--control-height) text-ink-secondary text-sm">{label}</span>
      {children}
    </div>
  );
}
