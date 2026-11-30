/** Inline marks a table cell can hold, written as Markdown: `**`, `*`, `~~`, `==`. */
export type Mark = 'bold' | 'italic' | 'strike' | 'highlight';

/** A stretch of text with the same marks. A cell is a list of these, flat, so a selection maps onto it directly. */
export interface Run {
  readonly text: string;
  readonly marks: ReadonlySet<Mark>;
}

/** Outermost first: the order marks nest in when written, and the order they are read. */
export const MARK_ORDER: readonly Mark[] = ['bold', 'strike', 'highlight', 'italic'];

const MARKERS: Record<Mark, string> = { bold: '**', strike: '~~', highlight: '==', italic: '*' };

/** A tree of marks, for writing Markdown and drawing cells: neighbours with the same mark share one node. */
export type MarkNode = { readonly kind: 'text'; readonly text: string } | { readonly kind: 'mark'; readonly mark: Mark; readonly children: MarkNode[] };

/** Reads a cell's Markdown into runs. Markers without a partner stay as text. */
export function parseRuns(markdown: string): Run[] {
  const runs: Run[] = [];
  readInto(markdown, new Set(), runs);
  return mergeRuns(runs);
}

/** Writes runs back as Markdown. */
export function runsMarkdown(runs: readonly Run[]): string {
  return nodesMarkdown(nestRuns(runs));
}

/** The text without any marks. */
export function runsText(runs: readonly Run[]): string {
  return runs.map((run) => run.text).join('');
}

/**
 * Groups runs into nested marks. The mark with the longest unbroken stretch goes outside,
 * so `*a **b** c*` stays that way; ties go by MARK_ORDER, so `***x***` is bold outside.
 */
export function nestRuns(runs: readonly Run[], remaining: readonly Mark[] = MARK_ORDER): MarkNode[] {
  const mark = outermostMark(runs, remaining);
  if (mark === null) return runs.filter((run) => run.text !== '').map((run) => ({ kind: 'text', text: run.text }));

  const rest = remaining.filter((other) => other !== mark);
  const nodes: MarkNode[] = [];
  for (const group of groupBy(runs, (run) => run.marks.has(mark))) {
    const inner = nestRuns(group.items, rest);
    if (group.key) nodes.push({ kind: 'mark', mark, children: inner });
    else nodes.push(...inner);
  }
  return nodes;
}

function outermostMark(runs: readonly Run[], marks: readonly Mark[]): Mark | null {
  let best: Mark | null = null;
  let bestLength = 0;
  for (const mark of marks) {
    const groups = groupBy(runs, (run) => run.marks.has(mark)).filter((group) => group.key);
    const longest = Math.max(0, ...groups.map((group) => runsText(group.items).length));
    if (longest > bestLength) {
      best = mark;
      bestLength = longest;
    }
  }
  return best;
}

/** Whether every character from `start` to `end` has the mark. */
export function hasMark(runs: readonly Run[], start: number, end: number, mark: Mark): boolean {
  const picked = sliceRuns(runs, start, end).filter((run) => run.text !== '');
  return picked.length > 0 && picked.every((run) => run.marks.has(mark));
}

/** Turns a mark off from `start` to `end` when all of it has the mark, else on. */
export function toggleMark(runs: readonly Run[], start: number, end: number, mark: Mark): Run[] {
  const turnOn = !hasMark(runs, start, end, mark);
  const total = runsText(runs).length;
  const before = sliceRuns(runs, 0, start);
  const middle = sliceRuns(runs, start, end).map((run) => ({ text: run.text, marks: withMark(run.marks, mark, turnOn) }));
  const after = sliceRuns(runs, end, total);
  return mergeRuns([...before, ...middle, ...after]);
}

/** Neighbouring runs with the same marks become one; empty runs go. */
export function mergeRuns(runs: readonly Run[]): Run[] {
  const merged: Run[] = [];
  for (const run of runs) {
    if (run.text === '') continue;
    const last = merged.at(-1);
    if (last !== undefined && sameMarks(last.marks, run.marks)) merged[merged.length - 1] = { text: last.text + run.text, marks: last.marks };
    else merged.push(run);
  }
  return merged;
}

function readInto(text: string, marks: ReadonlySet<Mark>, runs: Run[]) {
  let plain = '';
  let index = 0;
  while (index < text.length) {
    const found = markAt(text, index, marks);
    if (found === null) {
      plain += text[index] ?? '';
      index += 1;
      continue;
    }
    runs.push({ text: plain, marks });
    plain = '';
    const marker = MARKERS[found.mark];
    readInto(text.slice(index + marker.length, found.close), new Set([...marks, found.mark]), runs);
    index = found.close + marker.length;
  }
  runs.push({ text: plain, marks });
}

/** The mark that opens at `index` and where it closes, or null. Inner text can't start or end with a space. */
function markAt(text: string, index: number, open: ReadonlySet<Mark>): { mark: Mark; close: number } | null {
  for (const mark of MARK_ORDER) {
    const marker = MARKERS[mark];
    if (open.has(mark) || !text.startsWith(marker, index)) continue;
    // A single `*` is italic only when it isn't the start of `**`.
    if (mark === 'italic' && text.startsWith('**', index)) continue;
    const close = closingMarker(text, index + marker.length, marker);
    const inner = close === -1 ? '' : text.slice(index + marker.length, close);
    if (inner !== '' && inner.trim() === inner) return { mark, close };
  }
  return null;
}

function closingMarker(text: string, from: number, marker: string): number {
  let index = from;
  while (index < text.length) {
    // Italic's `*` must skip the `**` of bold text inside it.
    if (marker === '*' && text.startsWith('**', index)) {
      index += 2;
      continue;
    }
    if (text.startsWith(marker, index)) return lastInStarRun(text, index, marker);
    index += 1;
  }
  return -1;
}

/** In `***`, bold's `**` closes on the last two, so `***a***` reads as bold around italic, as it is written. */
function lastInStarRun(text: string, index: number, marker: string): number {
  let close = index;
  while (marker === '**' && text[close + marker.length] === '*') close += 1;
  return close;
}

function nodesMarkdown(nodes: readonly MarkNode[]): string {
  return nodes
    .map((node) => {
      if (node.kind === 'text') return node.text;
      const inner = nodesMarkdown(node.children);
      // Spaces at the edges go outside the markers: `**a **` is not bold in Markdown.
      const trimmed = inner.trim();
      if (trimmed === '') return inner;
      const lead = inner.slice(0, inner.length - inner.trimStart().length);
      const trail = inner.slice(inner.trimEnd().length);
      const marker = MARKERS[node.mark];
      return `${lead}${marker}${trimmed}${marker}${trail}`;
    })
    .join('');
}

/** The runs between two character offsets, cut at the edges. */
function sliceRuns(runs: readonly Run[], start: number, end: number): Run[] {
  const sliced: Run[] = [];
  let offset = 0;
  for (const run of runs) {
    const runEnd = offset + run.text.length;
    const from = Math.max(start, offset);
    const to = Math.min(end, runEnd);
    if (from < to) sliced.push({ text: run.text.slice(from - offset, to - offset), marks: run.marks });
    offset = runEnd;
  }
  return sliced;
}

function withMark(marks: ReadonlySet<Mark>, mark: Mark, on: boolean): ReadonlySet<Mark> {
  const next = new Set(marks);
  if (on) next.add(mark);
  else next.delete(mark);
  return next;
}

function sameMarks(a: ReadonlySet<Mark>, b: ReadonlySet<Mark>): boolean {
  return a.size === b.size && [...a].every((mark) => b.has(mark));
}

function groupBy<T>(items: readonly T[], keyOf: (item: T) => boolean): { key: boolean; items: T[] }[] {
  const groups: { key: boolean; items: T[] }[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}
