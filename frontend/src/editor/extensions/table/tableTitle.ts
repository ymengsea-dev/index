import type { EditorView } from '@codemirror/view';
import { focusCell, tableLines } from './tableEdits.ts';

/**
 * The table's name over it, like a board's, typed in place. It is saved with the
 * table's other settings, and the ⋯ menu hides it.
 */
export function makeTitle(view: EditorView, block: HTMLElement, title: string): HTMLElement {
  const element = document.createElement('div');
  element.className = 'cm-table-title';
  element.contentEditable = 'plaintext-only';
  element.dataset.placeholder = 'Untitled';
  element.setAttribute('role', 'heading');
  element.setAttribute('aria-level', '3');
  element.textContent = title;
  // A name is one line: Enter and ↓ go to the first cell.
  element.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    focusCell(view, tableLines(view, block).first.from, { row: 0, column: 0 });
  });
  return element;
}

/** Shows a name changed elsewhere (undo, another app), leaving it alone while it is typed in. */
export function syncTitle(block: HTMLElement, title: string) {
  const element = block.querySelector('.cm-table-title');
  if (element === null || element === document.activeElement || element.textContent === title) return;
  element.textContent = title;
}
