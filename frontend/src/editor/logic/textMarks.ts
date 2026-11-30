/** Wraps or unwraps part of a line of note text in a Markdown marker, as the selection toolbar does. */
export interface WrapResult {
  readonly text: string;
  readonly from: number;
  readonly to: number;
}

/**
 * Toggles `marker` (`**`, `*`, `~~`, `==`) around `from`–`to` in a line: removes it when the
 * selection already sits inside it, else adds it. Spaces at the selection's edges stay outside.
 */
export function toggleWrap(text: string, from: number, to: number, marker: string): WrapResult {
  const start = from + (text.slice(from, to).length - text.slice(from, to).trimStart().length);
  const end = to - (text.slice(from, to).length - text.slice(from, to).trimEnd().length);
  if (start >= end) return { text, from, to };

  if (isWrapped(text, start, end, marker)) {
    const size = marker.length;
    const unwrapped = text.slice(0, start - size) + text.slice(start, end) + text.slice(end + size);
    return { text: unwrapped, from: start - size, to: end - size };
  }
  const wrapped = text.slice(0, start) + marker + text.slice(start, end) + marker + text.slice(end);
  return { text: wrapped, from: start + marker.length, to: end + marker.length };
}

/** Whether the text just outside `start`–`end` is the marker on both sides. */
export function isWrapped(text: string, start: number, end: number, marker: string): boolean {
  if (marker.startsWith('*')) return starsMatch(starsBefore(text, start), starsAfter(text, end), marker.length);
  return text.slice(start - marker.length, start) === marker && text.slice(end, end + marker.length) === marker;
}

// Runs of `*` hold bold (2) and italic (1) together: `***` is both.
function starsMatch(before: number, after: number, size: number): boolean {
  const run = Math.min(before, after);
  return size === 2 ? run >= 2 : run % 2 === 1;
}

function starsBefore(text: string, index: number): number {
  let count = 0;
  while (text[index - 1 - count] === '*') count += 1;
  return count;
}

function starsAfter(text: string, index: number): number {
  let count = 0;
  while (text[index + count] === '*') count += 1;
  return count;
}
