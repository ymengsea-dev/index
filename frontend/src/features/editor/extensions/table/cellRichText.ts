import { mergeRuns, nestRuns, parseRuns, runsMarkdown } from '../../utils/inlineMarks.ts';
import type { Mark, MarkNode, Run } from '../../types.ts';

const TAGS: Record<Mark, string> = { bold: 'strong', italic: 'em', strike: 's', highlight: 'mark' };

/** Elements the browser may add while editing (⌘B makes `<b>`), read as the same marks. */
const MARK_OF_TAG: Record<string, Mark> = {
  STRONG: 'bold',
  B: 'bold',
  EM: 'italic',
  I: 'italic',
  S: 'strike',
  STRIKE: 'strike',
  DEL: 'strike',
  MARK: 'highlight',
};

/** Draws a cell's Markdown as text with `<strong>`, `<em>`, `<s>` and `<mark>`; the markers never show. */
export function renderCellText(cell: HTMLElement, markdown: string) {
  cell.replaceChildren(...nodesToDom(nestRuns(parseRuns(markdown))));
}

/** Draws runs into a cell, as after a toolbar change. */
export function renderRuns(cell: HTMLElement, runs: readonly Run[]) {
  cell.replaceChildren(...nodesToDom(nestRuns(runs)));
}

/** The cell's text and marks as they show now. */
export function readRuns(cell: HTMLElement): Run[] {
  const runs: Run[] = [];
  collectRuns(cell, new Set(), runs);
  return mergeRuns(runs);
}

/** The cell's Markdown as it shows now. */
export function readCellMarkdown(cell: HTMLElement): string {
  return runsMarkdown(readRuns(cell));
}

/** The selection inside `cell` as character offsets, or null when it isn't all in the cell. */
export function selectionOffsets(cell: HTMLElement): { start: number; end: number } | null {
  const selection = window.getSelection();
  if (selection === null || selection.rangeCount === 0) return null;
  const range = selection.getRangeAt(0);
  if (!cell.contains(range.startContainer) || !cell.contains(range.endContainer)) return null;
  return { start: offsetOf(cell, range.startContainer, range.startOffset), end: offsetOf(cell, range.endContainer, range.endOffset) };
}

/** Selects from `start` to `end` in the cell's text again, after it was drawn anew. */
export function selectOffsets(cell: HTMLElement, start: number, end: number) {
  const from = pointAt(cell, start);
  const to = pointAt(cell, end);
  const range = document.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}

function nodesToDom(nodes: readonly MarkNode[]): Node[] {
  return nodes.map((node) => {
    if (node.kind === 'text') return document.createTextNode(node.text);
    const element = document.createElement(TAGS[node.mark]);
    element.append(...nodesToDom(node.children));
    return element;
  });
}

function collectRuns(node: Node, marks: ReadonlySet<Mark>, runs: Run[]) {
  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      runs.push({ text: child.textContent ?? '', marks });
      continue;
    }
    if (!(child instanceof HTMLElement)) continue;
    const mark = MARK_OF_TAG[child.tagName];
    collectRuns(child, mark === undefined ? marks : new Set([...marks, mark]), runs);
  }
}

function offsetOf(cell: HTMLElement, node: Node, offset: number): number {
  const range = document.createRange();
  range.setStart(cell, 0);
  range.setEnd(node, offset);
  return range.toString().length;
}

/** The text node and offset at a character offset, walking the cell's text in order. */
function pointAt(cell: HTMLElement, target: number): { node: Node; offset: number } {
  const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
  let passed = 0;
  let last: Node | null = null;
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const length = node.textContent?.length ?? 0;
    if (passed + length >= target) return { node, offset: target - passed };
    passed += length;
    last = node;
  }
  return last === null ? { node: cell, offset: 0 } : { node: last, offset: last.textContent?.length ?? 0 };
}
