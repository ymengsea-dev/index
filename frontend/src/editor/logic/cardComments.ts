/** A comment on a board card, kept in its front matter as `"2026-11-29 14:05 · Looks good"`. */
export interface CardComment {
  /** Local time, `YYYY-MM-DD HH:MM`. */
  readonly at: string;
  readonly text: string;
}

export const COMMENTS_KEY = 'comments';
const SEPARATOR = ' · ';

export function commentItem(comment: CardComment): string {
  return `${comment.at}${SEPARATOR}${comment.text}`;
}

/** Reads an item back. One written by hand without a time is kept as plain text. */
export function parseComment(item: string): CardComment {
  const match = /^(\d{4}-\d{2}-\d{2} \d{2}:\d{2}) · ([\s\S]*)$/.exec(item);
  if (match === null) return { at: '', text: item };
  return { at: match[1] ?? '', text: match[2] ?? '' };
}

/** `date` as `YYYY-MM-DD HH:MM` in local time. */
export function commentTime(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  const day = `${String(date.getFullYear())}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`;
}
